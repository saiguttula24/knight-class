import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import {
  chanceToWin,
  describeMove,
  explainWithoutAi,
  findFacts,
  fromMoves,
  pickMoments,
  readGame,
  summarizeWithoutAi,
} from '../../../../api/src/chess';
import type { Color, Evaluation, Game, Lesson, MomentFacts } from '../../../../api/src/contract';
import { Address } from '../address';
import type { BoardView } from '../board/board-view';
import { Coach, type Topic } from '../coach/coach';
import { Analyst } from '../engine/analyst';
import type { ShelfKing } from '../kings/king';
import { Kings } from '../kings/kings';
import { Shown } from '../text/shown';
import { sayWho } from '../visit/words';
import { inGame, inMoment, START } from './board-view';
import { loadExample } from './examples';
import { takeFacts, takeLesson } from './merge';
import {
  addTry,
  dropCheck,
  fresh,
  isUntouched,
  knownTry,
  showAnswer,
  startCheck,
  tryAgain,
  type Progress,
  type Try,
} from './steps';
import { sayProgress } from './words';

/** opening: the game is on its way. analysis: the engine looks at every position. missing: nobody knows this game. */
export type Page = 'opening' | 'analysis' | 'lesson' | 'missing';

const EMPTY: Game = { moves: [] };

/** The whole game, move by move, with the moments that decided it. */
@Injectable({ providedIn: 'root' })
export class LessonStore {
  private readonly analyst = inject(Analyst);
  private readonly kings = inject(Kings);
  private readonly shown = inject(Shown);
  readonly coach = inject(Coach);

  readonly page = signal<Page>('opening');
  readonly game = signal<Game>(EMPTY);
  readonly title = signal('');
  readonly about = signal('');
  readonly side = signal<Color>('white');
  /** True for a famous game that brings its lesson along */
  readonly isSaved = signal(false);
  /** One entry for every position of the game. Entries are missing while the engine is still working. */
  readonly evaluations = signal<(Evaluation | undefined)[]>([]);
  readonly reading = signal('');
  readonly engineProblem = signal('');

  readonly lesson = signal<Lesson | undefined>(undefined);
  readonly progress = signal<Progress[]>([]);
  /** The moment on the page. One past the last moment is the look back at the whole game. */
  readonly current = signal(0);
  /** The coach's lesson, as long as its words for the moment on the page are held back: nobody likes a text that changes while they read it */
  readonly heldBack = signal<Lesson | undefined>(undefined);

  /** A position of the game that the visitor wants to see instead of the moment */
  private readonly visited = signal<number | undefined>(undefined);
  /** The position that the engine is looking at */
  private readonly reached = signal(0);
  private work = new AbortController();

  readonly topic = computed<Topic>(() => ({
    moves: this.game().moves.map(({ uci }) => uci),
    side: this.side(),
  }));
  readonly moments = computed(() => this.lesson()?.moments ?? []);
  readonly moment = computed(() => this.moments()[this.current()]);
  readonly isLookingBack = computed(() => this.page() === 'lesson' && !this.moment());
  readonly step = computed(() => this.progress()[this.current()] ?? fresh());
  /** True if the board shows something else than the position of the lesson */
  readonly isAway = computed(
    () => this.visited() !== undefined || this.shown.pressed() !== undefined,
  );
  readonly isGoingThrough = computed(() => this.visited() !== undefined);

  /** Where the board stands in the game, for the curve */
  readonly gameIndex = computed(() => {
    if (this.page() === 'analysis') return this.reached();
    const moment = this.moment();
    return this.visited() ?? (moment ? moment.facts.ply - 1 : this.game().moves.length);
  });

  readonly board = computed<BoardView>(() => {
    const [game, visited, moment, step] = [this.game(), this.visited(), this.moment(), this.step()];
    const facts = this.moments().map((one) => one.facts);
    if (this.page() !== 'lesson') return inGame(game, this.reached());
    if (visited !== undefined) return inGame(game, visited, facts);
    if (!moment) return inGame(game, game.moves.length, facts);
    const checked = step.checking
      ? describeMove(moment.facts.move.before, step.checking)
      : undefined;
    return inMoment(moment.facts, step, checked);
  });

  /** The share of White at every position that the engine has looked at, 0 to 100 */
  readonly shares = computed(() =>
    this.evaluations().map((evaluation) => evaluation && chanceToWin(evaluation.score, 'white')),
  );

  constructor() {
    const { place } = inject(Address);
    effect(() => {
      const { page, ...where } = place();
      untracked(
        () => void (page === 'game' ? this.open((where as { id: string }).id) : this.leave()),
      );
    });
    effect(() => {
      const facts = this.coach.facts();
      untracked(() => this.takeFacts(facts));
    });
    effect(() => {
      const lesson = this.coach.lesson();
      untracked(() => lesson && this.takeWords(lesson));
    });
  }

  // ------------------------------------------------------------------ opening games

  /** A famous game with its saved lesson, or a game from the shelf */
  private async open(id: string): Promise<void> {
    this.leave();
    const { signal } = this.work;
    const example = await loadExample(id).catch(() => undefined);
    if (signal.aborted) return;
    if (example) {
      this.show(readGame(example.pgn), example.side, example.title, example.about);
      this.isSaved.set(true);
      this.evaluations.set(example.evaluations);
      return this.startLesson(example.lesson);
    }
    const king = this.kings.shelf().find(({ game }) => game.id === id);
    if (!king) return this.page.set('missing');
    this.show(fromMoves(king.game.moves), king.game.side, sayWho(king, Date.now()), '');
    await this.analyze(king);
  }

  private show(game: Game, side: Color, title: string, about: string): void {
    this.game.set(game);
    this.side.set(side);
    this.title.set(title);
    this.about.set(about);
  }

  private leave(): void {
    this.work.abort();
    this.work = new AbortController();
    this.page.set('opening');
    this.game.set(EMPTY);
    this.isSaved.set(false);
    this.lesson.set(undefined);
    this.evaluations.set([]);
    this.heldBack.set(undefined);
    this.engineProblem.set('');
    this.reached.set(0);
    this.showLesson();
  }

  /** The lesson starts with the moment of the rescue. If that is won back, its answer is no secret any more. */
  private async analyze({ point, wonBackAt }: ShelfKing): Promise<void> {
    const { signal } = this.work;
    const game = this.game();
    this.reading.set(sayProgress(0, game.moves.length + 1, false));
    this.page.set('analysis');
    try {
      const evaluations = await this.analyst.analyze(
        game,
        (index, evaluation) => this.takeEvaluation(index, evaluation),
        signal,
      );
      if (signal.aborted) return;
      this.evaluations.set(evaluations);
      const lesson = writeLesson(game, evaluations, this.side());
      this.startLesson(lesson);
      const known = lesson.moments.findIndex(({ facts }) => facts.ply === point?.ply);
      this.current.set(Math.max(0, known));
      if (wonBackAt)
        this.progress.update((all) =>
          all.map((progress, index) => (index === known ? showAnswer(progress) : progress)),
        );
      this.askCoach(lesson);
    } catch (error) {
      if (signal.aborted) return;
      this.engineProblem.set(
        error instanceof Error
          ? error.message
          : 'The chess engine stopped working. Reload the page and try again.',
      );
    }
  }

  private takeEvaluation(index: number, evaluation: Evaluation): void {
    const again = this.evaluations()[index] !== undefined;
    this.evaluations.update((known) => Object.assign([...known], { [index]: evaluation }));
    this.reached.set(index);
    this.reading.set(sayProgress(index, this.game().moves.length + 1, again));
  }

  private startLesson(lesson: Lesson): void {
    this.lesson.set(lesson);
    this.progress.set(lesson.moments.map(fresh));
    this.current.set(0);
    this.showLesson();
    this.page.set('lesson');
  }

  // ------------------------------------------------------------------ the coach writes

  /** The lesson has the words of the code already. If the coach knows this game from the rescue, nobody asks it twice. */
  private askCoach({ moments }: Lesson): void {
    const known = this.coach.isAbout(this.topic()) ? this.coach.lesson() : undefined;
    if (known) return this.takeWords(known);
    if (moments.length > 0)
      void this.coach.teach(
        this.topic(),
        moments.map(({ facts }) => facts.ply),
      );
  }

  private takeFacts(facts: MomentFacts[]): void {
    const isFresh = (index: number) => isUntouched(this.progress()[index] ?? fresh());
    this.lesson.update((lesson) => lesson && takeFacts(lesson, facts, isFresh, explainWithoutAi));
  }

  private takeWords(fromCoach: Lesson): void {
    const reading = this.step().step === 'answer' ? this.moment()?.facts.ply : undefined;
    if (this.lesson()) this.heldBack.set(reading === undefined ? undefined : fromCoach);
    this.lesson.update((lesson) => lesson && takeLesson(lesson, fromCoach, reading));
  }

  /** Puts the coach's words into the moment that was left alone while the pupil was reading it */
  showCoachWords(): void {
    const fromCoach = this.heldBack();
    this.heldBack.set(undefined);
    if (fromCoach) this.lesson.update((lesson) => lesson && takeLesson(lesson, fromCoach));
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
    this.showLesson();
    this.progress.update((all) =>
      all.map((progress, at) => (at === index ? change(progress) : progress)),
    );
  }

  goTo(index: number): void {
    this.showCoachWords();
    this.current.set(Math.max(0, Math.min(index, this.moments().length)));
    this.showLesson();
  }

  // ------------------------------------------------------------------ the board

  showGame(index: number): void {
    this.shown.clear();
    this.visited.set(Math.max(0, Math.min(index, this.game().moves.length)));
  }

  showLesson(): void {
    this.shown.clear();
    this.visited.set(undefined);
  }

  /** The arrow keys walk along the line on the board, or through the game if no line is open. */
  walk(by: 1 | -1): void {
    const pressed = this.shown.pressed();
    if (pressed) return this.shown.press(pressed.line, pressed.index + by);
    this.showGame(this.gameIndex() + by);
  }
}

/** A lesson with the texts of the code. It is complete, so the pupil never waits for the AI. */
function writeLesson(game: Game, evaluations: Evaluation[], side: Color): Lesson {
  const facts = pickMoments(game, evaluations, side).map((moment) =>
    findFacts(game, moment, evaluations[moment.ply], evaluations[moment.ply - 1]),
  );
  const moments = facts.map((one, index) => ({
    facts: one,
    explanation: explainWithoutAi(one, index),
  }));
  return {
    id: 'local',
    createdAt: new Date().toISOString(),
    side,
    moments,
    ...summarizeWithoutAi(facts, side),
    steps: [],
    removed: [],
    model: '',
  };
}
