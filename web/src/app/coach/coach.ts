import { inject, Injectable, signal } from '@angular/core';
import type {
  Answer,
  CoachEvent,
  Color,
  Lesson,
  MomentFacts,
  Status,
} from '../../../../api/src/contract';
import { Api } from './api';
import { sayWhyNoCoach, sayWhyNoQuestions } from './words';

/** The part of a game that the coach talks about */
export interface Topic {
  /** All moves of the game as UCI */
  moves: string[];
  side: Color;
}

export interface Exchange {
  question: string;
  /** What the agent is doing right now, as long as there is no answer */
  step: string;
  answer?: Answer;
  problem?: string;
}

/** idle: nobody has asked. writing: the agent is at work. ready: its lesson is there. off: the words of the code stay, and `note` says why. */
export type CoachState = 'idle' | 'writing' | 'ready' | 'off';

/** The AI coach on the server: one lesson at a time, and questions about it. */
@Injectable({ providedIn: 'root' })
export class Coach {
  private readonly api = inject(Api);
  private work = new AbortController();

  readonly status = signal<Status | undefined>(undefined);
  readonly state = signal<CoachState>('idle');
  readonly note = signal('');
  /** What the agent is doing right now */
  readonly step = signal('');
  /** The facts of its own engine. The coach writes about them. */
  readonly facts = signal<MomentFacts[]>([]);
  readonly lesson = signal<Lesson | undefined>(undefined);
  /** The questions about a move, by its ply */
  readonly exchanges = signal<Record<number, Exchange[]>>({});

  private topic?: Topic;

  whyNoQuestions = (): string | undefined => sayWhyNoQuestions(this.status());

  /** Forgets the last lesson and stops whatever is still being written. */
  clear(): void {
    this.work.abort();
    this.work = new AbortController();
    this.topic = undefined;
    this.state.set('idle');
    this.note.set('');
    this.step.set('');
    this.facts.set([]);
    this.lesson.set(undefined);
    this.exchanges.set({});
  }

  isAbout = ({ moves, side }: Topic): boolean =>
    this.topic?.side === side && this.topic.moves.join() === moves.join();

  /** Lets the coach write about these moves. Nobody has to wait for it. */
  async teach(topic: Topic, plies: number[]): Promise<void> {
    this.clear();
    this.topic = topic;
    const { moves, side } = topic;
    const { signal } = this.work;
    this.state.set('writing');
    this.step.set('The coach is reading the game');
    await this.load();
    if (signal.aborted) return;
    const why = sayWhyNoCoach(this.status(), moves.length);
    if (why) return this.giveUp(why);
    try {
      for await (const event of this.api.startLesson({ moves, side, plies }, signal))
        this.take(event);
      if (this.state() === 'writing') this.giveUp('The coach stopped before it was done.');
    } catch {
      if (!signal.aborted) this.giveUp('The coach did not answer.');
    }
  }

  async ask({ moves, side }: Topic, ply: number, question: string): Promise<void> {
    const { signal } = this.work;
    const change = (exchange: Partial<Exchange>) =>
      this.exchanges.update((all) => ({
        ...all,
        [ply]: all[ply].map((one, at) =>
          at === all[ply].length - 1 ? { ...one, ...exchange } : one,
        ),
      }));
    this.exchanges.update((all) => ({
      ...all,
      [ply]: [...(all[ply] ?? []), { question, step: 'The coach is reading your question' }],
    }));
    try {
      for await (const event of this.api.ask({ moves, side, ply, question }, signal)) {
        if (event.type === 'step') change({ step: event.text });
        else if (event.type === 'answer') {
          change({ answer: event.answer });
          this.count('questions', event.left);
        } else if (event.type !== 'facts' && event.type !== 'lesson') {
          change({ problem: event.text });
          this.refuse(event.type, 'questions');
        }
      }
      const last = this.exchanges()[ply]?.at(-1);
      if (last && !last.answer && !last.problem)
        change({ problem: 'The coach stopped before the answer was done. Please ask again.' });
    } catch (error) {
      if (!signal.aborted)
        change({
          problem:
            error instanceof Error ? error.message : 'The coach did not answer. Please ask again.',
        });
    }
  }

  /** How much the coach can still do today. A server that was asleep is asked again with the next lesson. */
  async load(): Promise<void> {
    if (this.status()) return;
    await this.api.getStatus().then(
      (status) => this.status.set(status),
      () => undefined,
    );
  }

  private take(event: CoachEvent): void {
    if (event.type === 'step') return this.step.set(event.text);
    if (event.type === 'facts') return this.facts.set(event.moments);
    if (event.type === 'answer') return;
    if (event.type !== 'lesson') {
      this.refuse(event.type, 'lessons');
      return this.giveUp(event.text);
    }
    this.count('lessons', event.left);
    this.lesson.set(event.lesson);
    this.state.set(event.lesson.model ? 'ready' : 'off');
  }

  /** The server said no. From now on the page says so before the visitor asks again. */
  private refuse(type: 'limit' | 'used-up' | 'error', what: 'lessons' | 'questions'): void {
    if (type === 'used-up')
      this.status.update((status) => status && { ...status, available: false });
    if (type === 'limit') this.count(what, 0);
  }

  private count(what: 'lessons' | 'questions', left: number): void {
    this.status.update((status) => status && { ...status, left: { ...status.left, [what]: left } });
  }

  private giveUp(why: string): void {
    this.note.set(why);
    this.state.set('off');
  }
}
