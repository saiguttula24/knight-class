import { Injectable } from '@angular/core';
import type { Evaluation } from '../../../../api/src/contract';
import { Engine, type CompareOptions } from './engine';

type Look = Engine['evaluate'];
/** Work for the engine that can be stopped at any moment */
type Task<T> = (look: Look, signal: AbortSignal) => Promise<T>;

/**
 * The one engine of the whole page, because a phone has no room for two. Everybody can ask it like any other engine.
 * Tasks in the background get what is left. They stop as soon as somebody asks, and begin again when nobody waits.
 */
@Injectable({ providedIn: 'root' })
export class SharedEngine extends Engine {
  /** Ends when all questions so far have an answer */
  private answers = Promise.resolve();
  private background = new AbortController();

  constructor() {
    super();
  }

  override compare(fen: string, options: CompareOptions): Promise<Evaluation[]> {
    this.background.abort();
    const answer = super.compare(fen, options);
    this.answers = Promise.allSettled([this.answers, answer]).then(() => undefined);
    return answer;
  }

  async inBackground<T>(task: Task<T>, signal: AbortSignal): Promise<T> {
    // What a task has found out before it was stopped is there at once when it begins again.
    const found = new Map<string, Evaluation>();
    for (;;) {
      await this.untilNobodyWaits();
      signal.throwIfAborted();
      const background = (this.background = new AbortController());
      const either = AbortSignal.any([signal, background.signal]);
      const look: Look = async (fen, options) => {
        const question = `${options.depth} ${fen}`;
        const [best] = found.has(question)
          ? [found.get(question)!]
          : await super.compare(fen, { ...options, lines: 1, signal: either });
        found.set(question, best);
        return best;
      };
      try {
        return await task(look, either);
      } catch (error) {
        if (signal.aborted || !background.signal.aborted) throw error;
      }
    }
  }

  /** New questions can come while it waits for the answers to the others. */
  private async untilNobodyWaits(): Promise<void> {
    for (let known; known !== this.answers;) await (known = this.answers);
  }
}
