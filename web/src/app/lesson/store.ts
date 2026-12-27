import { computed, inject, Injectable, signal } from '@angular/core';
import {
  chanceToWin,
  describeMove,
  explainWithoutAi,
  findFacts,
  GameError,
  pickMoments,
  readGame,
  summarizeWithoutAi,
} from '../../../../api/src/chess';
import type {
  Answer,
  CoachEvent,
  Color,
  Evaluation,
  Game,
  Lesson,
  Line,
  LineMove,
  Status,
} from '../../../../api/src/contract';
import { Api } from '../api';
import { Analyst } from '../engine/analyst';
import { examples, firstExample, loadExample } from './examples';
import { afterMove, inGame, inMoment, type BoardView } from './board-view';
import { takeFacts, takeLesson } from './merge';
import { addTry, dropCheck, fresh, isUntouched, knownTry, showAnswer, startCheck, tryAgain, type Progress, type Try } from './steps';
import { other, sayProgress, sayTitle, sayWhyNoCoach, sayWhyNoQuestions } from './words';

export type Page = 'start' | 'analysis' | 'lesson';

/** What the board shows instead of the lesson: a position of the game, or a move of a line */
export type View = { kind: 'lesson' } | { kind: 'game'; index: number } | { kind: 'line'; line: Line; index: number };

/** writing: the agent is at work. ready: its words are in the lesson. off: the code's words stay, and `note` says why. */
export interface Coach {
  state: 'saved' | 'writing' | 'ready' | 'off';
  note: string;
}

export interface Exchange {
  question: string;
  /** What the agent is doing right now, as long as there is no answer */
  step: string;
  answer?: Answer;
  problem?: string;
}

/** The address of a pasted game. It only lives as long as the page. */
const OWN_GAME = 'my-game';

const LESSON_VIEW: View = { kind: 'lesson' };
const NO_COACH: Coach = { state: 'off', note: '' };

@Injectable({ providedIn: 'root' })
export class LessonStore {
  private readonly api = inject(Api);
  private readonly analyst = inject(Analyst);

  readonly page = signal<Page>('start');
  readonly examples = examples;
  /** The first example. Its position waits on the board of the start page. */
  readonly opening = firstExample;
  readonly status = signal<Status | undefined>(undefined);
  /** A sentence for the start page if something could not be opened */
  readonly notice = signal('');
  /** True while a game from the address is on its way, so the start page does not flash up before it */
  readonly isOpening = signal(false);

  readonly pasted = signal('');
  readonly pasteProblem = signal('');

  readonly game = signal<Game | undefined>(undefined);
  readonly title = signal('');
  readonly about = signal('');
  readonly side = signal<Color>('white');
  /** One entry for every position of the game. Entries are missing while the engine is still working. */
  readonly evaluations = signal<(Evaluation | undefined)[]>([]);
  readonly reading = signal('');
  readonly engineProblem = signal('');

  readonly lesson = signal<Lesson | undefined>(undefined);
  readonly progress = signal<Progress[]>([]);
  /** The moment on the page. One past the last moment is the look back at the whole game. */
  readonly current = signal(0);
  readonly coach = signal<Coach>(NO_COACH);
  /** What the agent is doing right now */
  readonly coachStep = signal('');
  /** The coach's lesson, as long as its words for the moment on the page are held back: nobody likes a text that changes while they read it */
  readonly heldBack = signal<Lesson | undefined>(undefined);
  readonly exchanges = signal<Record<number, Exchange[]>>({});

  readonly view = signal<View>(LESSON_VIEW);
  /** A move of a text that the visitor points at */
  readonly peek = signal<LineMove | undefined>(undefined);

  private work = new AbortController();
  private own?: { game: Game; side: Color };
  private firstTry?: { id: string; uci: string };

  readonly moments = computed(() => this.lesson()?.moments ?? []);
  readonly moment = computed(() => this.moments()[this.current()]);
  readonly isLookingBack = computed(() => this.page() === 'lesson' && !this.moment());
  readonly step = computed(() => this.progress()[this.current()] ?? fresh());

  /** The first moment of the first example. A visitor can try it before reading anything. */
  readonly openingFacts = computed(() => this.opening.lesson.moments[0]);

  /** Where the board stands in the game, for the curve */
  readonly gameIndex = computed(() => {
    const [view, moment, game] = [this.view(), this.moment(), this.game()];
    if (this.page() === 'analysis') return this.reached();
    if (view.kind === 'game') return view.index;
    return moment ? moment.facts.ply - 1 : (game?.moves.length ?? 0);
  });

  readonly board = computed<BoardView>(() => {
    const peek = this.peek();
    if (peek) return afterMove(peek);
    if (this.page() === 'start') return inMoment(this.openingFacts().facts, fresh());
    return this.gameBoard(this.game()!);
  });

  readonly orientation = computed<Color>(() => (this.page() === 'start' ? this.opening.side : this.side()));

  /** True if the board shows something else than the position of the lesson */
  readonly isAway = computed(() => this.view().kind !== 'lesson');

  readonly whyNoQuestions = computed(() => sayWhyNoQuestions(this.status()));

  private readonly reached = signal(0);

  // ------------------------------------------------------------------ opening games

  /** How much the coach can still do today. The start page does not wait for it. */
  load = (): Promise<void> => this.api.getStatus().then((status) => this.status.set(status), () => undefined);

  /** Follows the address: nothing is the start page, everything else names a game. */
  async follow(address: string): Promise<void> {
    this.leave();
    if (!address) return;
    if (address === OWN_GAME && this.own) return this.analyze(this.own.game, this.own.side);
    if (address === OWN_GAME) return void history.replaceState(null, '', location.pathname);
    this.isOpening.set(true);
    await this.openExample(address);
    this.isOpening.set(false);
  }

  /** The pupil made a move on the board of the start page: the lesson of that game opens with this try. */
  startWithTry(uci: string): void {
    this.firstTry = { id: this.opening.id, uci };
    location.hash = this.opening.id;
  }

  /** Reads the pasted game. If it cannot be read, the text stays and the page says which move is the problem. */
  readPasted(side: Color): void {
    const text = this.pasted().trim();
    if (!text) return this.pasteProblem.set('Paste a game into the field first, or choose one of the examples.');
    try {
      const game = readGame(text);
      if (game.moves.length === 0) return this.pasteProblem.set('This text has no moves. Paste the moves of a game, for example: 1. e4 e5 2. Nf3');
      this.own = { game, side };
      this.pasteProblem.set('');
      if (location.hash === `#${OWN_GAME}`) void this.follow(OWN_GAME);
      else location.hash = OWN_GAME;
    } catch (error) {
      this.pasteProblem.set(error instanceof GameError ? error.message : 'This text cannot be read as a chess game.');
    }
  }

  /** Fetches the file of an example before anybody asks for it, so the click itself has nothing to wait for */
  prepare = (id: string) => void loadExample(id).catch(() => undefined);

  private async openExample(id: string): Promise<void> {
    const { signal } = this.work;
    const example = await loadExample(id).catch(() => undefined);
    if (signal.aborted) return;
    if (!example) return this.refuse(id);
    // The saved lesson is taken as it is: its moments may be chosen by hand.
    this.show(readGame(example.pgn), example.side, example.title, example.about);
    this.evaluations.set(example.evaluations);
    this.startLesson(example.lesson, { state: 'saved', note: '' });
    this.playFirstTry(id);
  }

  private refuse(id: string): void {
    const isExample = examples.some((example) => example.id === id);
    this.notice.set(
      isExample
        ? 'This game could not be loaded. Check your connection and choose it again.'
        : 'This address does not lead to a game. Choose one of the examples.',
    );
    history.replaceState(null, '', location.pathname);
  }

  private playFirstTry(id: string): void {
    const first = this.firstTry;
    this.firstTry = undefined;
    if (first?.id === id) void this.tryMove(first.uci);
  }

  private show(game: Game, side: Color, title: string, about: string): void {
    this.game.set(game);
    this.side.set(side);
    this.title.set(title);
    this.about.set(about);
    this.notice.set('');
  }

  /** Stops everything that belongs to the game on the page and goes back to the start page. */
  private leave(): void {
    this.work.abort();
    this.work = new AbortController();
    this.page.set('start');
    this.lesson.set(undefined);
    this.evaluations.set([]);
    this.exchanges.set({});
    this.coach.set(NO_COACH);
    this.coachStep.set('');
    this.heldBack.set(undefined);
    this.engineProblem.set('');
    this.view.set(LESSON_VIEW);
    this.peek.set(undefined);
  }

  // ------------------------------------------------------------------ the engine works

  private async analyze(game: Game, side: Color): Promise<void> {
    const { signal } = this.work;
    this.show(game, side, sayTitle(game), '');
    this.reached.set(0);
    this.reading.set(sayProgress(0, game.moves.length + 1, false));
    this.page.set('analysis');
    try {
      const evaluations = await this.analyst.analyze(game, (index, evaluation) => this.takeEvaluation(index, evaluation), signal);
      if (signal.aborted) return;
      this.evaluations.set(evaluations);
      this.teach(game, evaluations, side);
    } catch (error) {
      if (signal.aborted) return;
      this.engineProblem.set(error instanceof Error ? error.message : 'The chess engine stopped working. Reload the page and try again.');
    }
  }

  /** The lesson starts with the texts of the code, and the coach writes in the meantime. */
  private teach(game: Game, evaluations: Evaluation[], side: Color): void {
    const lesson = writeLesson(game, evaluations, side);
    this.startLesson(lesson, NO_COACH);
    if (lesson.moments.length > 0) void this.askCoach(game, lesson);
  }

  /** The same game from the other side of the board. The engine has seen every position already. */
  switchSide(): void {
    const [game, own] = [this.game(), this.own];
    if (!game || !own) return;
    own.side = other(own.side);
    this.work.abort();
    this.work = new AbortController();
    this.side.set(own.side);
    this.exchanges.set({});
    this.heldBack.set(undefined);
    this.teach(game, this.evaluations() as Evaluation[], own.side);
  }

  private takeEvaluation(index: number, evaluation: Evaluation): void {
    const positions = this.game()!.moves.length + 1;
    const again = this.evaluations()[index] !== undefined;
    this.evaluations.update((known) => Object.assign([...known], { [index]: evaluation }));
    this.reached.set(index);
    this.reading.set(sayProgress(index, positions, again));
  }

  private startLesson(lesson: Lesson, coach: Coach): void {
    this.lesson.set(lesson);
    this.progress.set(lesson.moments.map(fresh));
    this.current.set(0);
    this.coach.set(coach);
    this.view.set(LESSON_VIEW);
    this.page.set('lesson');
  }

  // ------------------------------------------------------------------ the coach writes

  private async askCoach(game: Game, lesson: Lesson): Promise<void> {
    const { signal } = this.work;
    // A server that was asleep when the page opened gets a second chance here.
    if (!this.status()) await this.load();
    if (signal.aborted) return;
    const why = sayWhyNoCoach(this.status(), game.moves.length);
    if (why) return this.coach.set({ state: 'off', note: why });
    this.coach.set({ state: 'writing', note: '' });
    this.coachStep.set('The coach is reading the game');
    const request = { moves: game.moves.map(({ uci }) => uci), side: lesson.side, plies: lesson.moments.map(({ facts }) => facts.ply) };
    try {
      for await (const event of this.api.startLesson(request, signal)) this.takeCoachEvent(event);
      if (this.coach().state === 'writing') this.coachIsOff('The coach stopped before the lesson was done');
    } catch {
      if (!signal.aborted) this.coachIsOff('The coach did not answer');
    }
  }

  private takeCoachEvent(event: CoachEvent): void {
    if (event.type === 'step') return this.coachStep.set(event.text);
    if (event.type === 'facts') {
      const untouched = (index: number) => isUntouched(this.progress()[index] ?? fresh());
      return this.lesson.update((lesson) => lesson && takeFacts(lesson, event.moments, untouched, explainWithoutAi));
    }
    if (event.type === 'lesson') {
      const reading = this.step().step === 'answer' ? this.moment()?.facts.ply : undefined;
      this.heldBack.set(reading === undefined ? undefined : event.lesson);
      this.lesson.update((lesson) => lesson && takeLesson(lesson, event.lesson, reading));
      this.status.update((status) => status && { ...status, left: { ...status.left, lessons: event.left } });
      return this.coach.set(event.lesson.model ? { state: 'ready', note: '' } : NO_COACH);
    }
    if (event.type === 'answer') return;
    this.takeRefusal(event.type, 'lessons');
    this.coachIsOff(event.text.replace(/\.$/, ''));
  }

  /** The server said no. From now on the page says so before the visitor asks again. */
  private takeRefusal(type: 'limit' | 'used-up' | 'error', what: 'lessons' | 'questions'): void {
    if (type === 'used-up') this.status.update((status) => status && { ...status, available: false });
    if (type === 'limit') this.status.update((status) => status && { ...status, left: { ...status.left, [what]: 0 } });
  }

  private coachIsOff(why: string): void {
    this.coach.set({ state: 'off', note: `${why}, so the texts of this lesson come from the code.` });
  }

  // ------------------------------------------------------------------ the pupil tries

  /** A move on the board or a typed one. The engine is only asked if the lesson does not know the move already. */
  async tryMove(uci: string): Promise<void> {
    const [moment, index] = [this.moment(), this.current()];
    if (!moment || this.step().step !== 'question') return;
    const { facts } = moment;
    const known = knownTry(facts, uci);
    if (known) return this.setProgress(index, (progress) => addTry(progress, known));

    const { signal } = this.work;
    this.setProgress(index, (progress) => startCheck(progress, uci));
    try {
      const best = this.evaluations()[facts.ply - 1]!;
      const { line, isGood } = await this.analyst.tryMove(facts.move.before, uci, best);
      if (signal.aborted) return;
      const tried: Try = { uci, line, verdict: isGood ? 'good' : 'wrong' };
      this.setProgress(index, (progress) => addTry(progress, tried));
    } catch {
      if (!signal.aborted) this.setProgress(index, dropCheck);
    }
  }

  tryAgain = () => this.setProgress(this.current(), tryAgain);
  showAnswer = () => this.setProgress(this.current(), showAnswer);

  private setProgress(index: number, change: (progress: Progress) => Progress): void {
    this.view.set(LESSON_VIEW);
    this.progress.update((all) => all.map((progress, at) => (at === index ? change(progress) : progress)));
  }

  /** Puts the coach's words into the moment that was left alone while the pupil was reading it */
  showCoachWords(): void {
    const fromCoach = this.heldBack();
    this.heldBack.set(undefined);
    if (fromCoach) this.lesson.update((lesson) => lesson && takeLesson(lesson, fromCoach));
  }

  goTo(index: number): void {
    this.showCoachWords();
    this.current.set(Math.max(0, Math.min(index, this.moments().length)));
    this.view.set(LESSON_VIEW);
    this.peek.set(undefined);
  }

  // ------------------------------------------------------------------ questions

  async ask(question: string): Promise<void> {
    const [moment, game] = [this.moment(), this.game()];
    if (!moment || !game) return;
    const { ply } = moment.facts;
    const { signal } = this.work;
    const change = (exchange: Partial<Exchange>) =>
      this.exchanges.update((all) => ({ ...all, [ply]: all[ply].map((one, at) => (at === all[ply].length - 1 ? { ...one, ...exchange } : one)) }));
    this.exchanges.update((all) => ({ ...all, [ply]: [...(all[ply] ?? []), { question, step: 'The coach is reading your question' }] }));
    try {
      const request = { moves: game.moves.map(({ uci }) => uci), side: this.side(), ply, question };
      for await (const event of this.api.ask(request, signal)) {
        if (event.type === 'step') change({ step: event.text });
        else if (event.type === 'answer') this.takeAnswer(event.answer, event.left, change);
        else if (event.type !== 'facts' && event.type !== 'lesson') {
          change({ problem: event.text });
          this.takeRefusal(event.type, 'questions');
        }
      }
      const last = this.exchanges()[ply]?.at(-1);
      if (last && !last.answer && !last.problem) change({ problem: 'The coach stopped before the answer was done. Please ask again.' });
    } catch (error) {
      if (!signal.aborted) change({ problem: error instanceof Error ? error.message : 'The coach did not answer. Please ask again.' });
    }
  }

  private takeAnswer(answer: Answer, left: number, change: (exchange: Partial<Exchange>) => void): void {
    change({ answer });
    this.status.update((status) => status && { ...status, left: { ...status.left, questions: left } });
  }

  // ------------------------------------------------------------------ the board

  showGame(index: number): void {
    const last = this.game()?.moves.length ?? 0;
    this.view.set({ kind: 'game', index: Math.max(0, Math.min(index, last)) });
  }

  showLine(line: Line, index: number): void {
    if (index < 0 || index >= line.moves.length) return;
    this.view.set({ kind: 'line', line, index });
  }

  showLesson = () => this.view.set(LESSON_VIEW);

  /** The arrow keys walk along the line on the board, or through the game if no line is open. */
  walk(by: 1 | -1): void {
    const view = this.view();
    if (view.kind === 'line') return this.showLine(view.line, view.index + by);
    this.showGame(this.gameIndex() + by);
  }

  isShown(line: Line, index: number): boolean {
    const view = this.view();
    return view.kind === 'line' && view.line === line && view.index === index;
  }

  /** The share of White at every position that the engine has looked at, 0 to 100 */
  readonly shares = computed(() => this.evaluations().map((evaluation) => evaluation && chanceToWin(evaluation.score, 'white')));

  private gameBoard(game: Game): BoardView {
    const [view, moment] = [this.view(), this.moment()];
    const facts = this.moments().map((one) => one.facts);
    if (this.page() === 'analysis') return inGame(game, this.reached());
    if (view.kind === 'line') return afterMove(view.line.moves[view.index]);
    if (view.kind === 'game') return inGame(game, view.index, facts);
    if (!moment) return inGame(game, game.moves.length, facts);
    const step = this.step();
    const checked = step.checking ? describeMove(moment.facts.move.before, step.checking) : undefined;
    return inMoment(moment.facts, step, checked);
  }
}

/** A lesson with the texts of the code. It is complete, so the pupil never waits for the AI. */
function writeLesson(game: Game, evaluations: Evaluation[], side: Color): Lesson {
  const facts = pickMoments(game, evaluations, side).map((moment) =>
    findFacts(game, moment, evaluations[moment.ply], evaluations[moment.ply - 1]),
  );
  const moments = facts.map((one, index) => ({ facts: one, explanation: explainWithoutAi(one, index) }));
  return { id: 'local', createdAt: new Date().toISOString(), side, moments, ...summarizeWithoutAi(facts, side), steps: [], removed: [], model: '' };
}
