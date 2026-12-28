import { signal, type Signal, type WritableSignal } from '@angular/core';
import { chanceToWin, describeMove, findFacts, judge } from '../../../../api/src/chess';
import type { Color, Evaluation, GameMove, Line, MomentFacts } from '../../../../api/src/contract';
import { GameBoard } from './game-board';
import type { RescueEngine } from './rescue-engine';
import {
  endingFor,
  goalFor,
  isLost,
  isNearlyMate,
  judgeMove,
  type Terms,
  type Verdict,
} from './rules';
import { sayDraw, sayHelp, sayLoss, TOO_HARD } from './words';

export type Phase = 'your-move' | 'checking' | 'stopped' | 'answering' | 'won-back';

export interface RescueState {
  phase: Phase;
  /** What the board shows now */
  fen: string;
  lastMove?: string;
  /** Good moves so far, and how many steps there are. The last step fills when the game is won back, and not before. */
  good: number;
  goal: number;
  /** Chance to win for the visitor, 0 to 100 */
  chance: number;
  /** How the last own move was */
  praise?: 'best' | 'good';
  /** Phase 'stopped': the move, the line that begins with it and goes on with its punishment, and one sentence about what it loses */
  stop?: { san: string; uci: string; isFromGame: boolean; answer: Line; text: string };
  help?: Help;
  /**
   * Phase 'won-back'. mate: checkmate. gave-up: the opponent gives up. held: an open position was saved.
   * clean: without help and without a move that was taken back.
   */
  ending?: { kind: 'mate' | 'gave-up' | 'held'; clean: boolean };
  /**
   * The rescue is over, and the king still lies there: every move was good, and the game is lost all the same. A sentence
   * for the visitor. No move is taken any more, but they can start again.
   */
  tooHard?: string;
  /** The engine does not work. A sentence for the visitor, who has the position back and can make the move again. */
  problem?: string;
}

/** Asked for by the visitor, more with every request: 1 words, 2 the piece, 3 the move */
export interface Help {
  level: 1 | 2 | 3;
  text: string;
  square?: string;
  uci?: string;
}

export interface RescueStart {
  fen: string;
  side: Color;
  /** What the engine says about this position, after a deep look */
  best: Evaluation;
  /** The move of the game, if it was a mistake. It never counts as a good move. */
  gameMove?: string;
  opponentRating?: number;
  /** So many good moves are needed. Without it, the chance to win at the start decides. */
  goal?: number;
  /** The moves of the game up to this position. With them, the words know what was taken just before. */
  moves?: string[];
}

/** The move of the visitor. Together with the answer of the opponent, everything has to be there within 700 ms. */
const FIRST_LOOK = { depth: 16, time: 250 };
/** Nothing is worse than a good move that is called a bad one, so the engine looks twice before it stops a doubtful move. */
const SECOND_LOOK = { depth: 18, time: 350 };
/** In points of the chance to win: a smaller loss can come from a look that was too short. */
const DOUBTFUL = 16;
/** The position after the answer of the opponent, at once and again while the visitor thinks */
const GLANCE = { depth: 14, time: 120 };
const LONG_LOOK = { depth: 20, time: 2000 };

type Ending = NonNullable<RescueState['ending']>;

const USUAL_RATING = 1000;
const DRAW = 50;
const DRAWN: Evaluation = { score: { cp: 0 }, line: [], depth: 0 };

/** The visitor plays on from the move that lost the game, against an opponent about as strong as the real one, and wins it back. */
export class Rescue {
  readonly state: Signal<RescueState>;
  private readonly shown: WritableSignal<RescueState>;
  private readonly board: GameBoard;
  private readonly terms: Terms;
  private readonly closing = new AbortController();
  private thinking = new AbortController();

  private readonly firstPly: number;
  /** What the engine says about the position in which the visitor has to move */
  private best: Evaluation;
  private goodMoves = 0;
  private praise?: 'best' | 'good';
  private help?: Help;
  private isClean = true;

  constructor(
    private readonly start: RescueStart,
    private readonly engine: RescueEngine,
  ) {
    const { fen, side, best, goal, moves } = start;
    const chance = chanceToWin(best.score, side);
    this.board = moves ? new GameBoard(moves) : new GameBoard([], fen);
    // Nobody wants a draw because of a position that came twice in the lost game.
    this.board.beginAnew();
    this.firstPly = this.board.moves.length + 1;
    this.terms = { side, start: chance, goal: goal ?? goalFor(chance) };
    this.best = best;
    this.shown = signal(this.view('your-move'));
    this.state = this.shown.asReadonly();
    void this.lookLonger();
  }

  /** A move of the visitor. In phase 'stopped' it takes the bad move back first. */
  async play(uci: string): Promise<void> {
    this.takeBack();
    if (!this.isMyTurn) return;
    await this.orGoBack(async () => {
      const move = this.board.play(uci);
      if (!move) return;
      this.thinking.abort();
      this.praise = undefined;
      this.show('checking');
      const isFromGame = move.ply === this.firstPly && uci === this.start.gameMove;
      const verdict = await this.judge(move, isFromGame);
      if (verdict.isGood) await this.accept(verdict);
      else this.stop(move, verdict, isFromGame);
    });
  }

  takeBack(): void {
    if (this.shown().phase !== 'stopped') return;
    this.board.takeBack();
    this.show('your-move');
    if (!this.help) void this.lookLonger();
  }

  askForHelp(): void {
    this.takeBack();
    if (!this.isMyTurn) return;
    // A longer look could change its mind after the piece was named.
    this.thinking.abort();
    this.isClean = false;
    const level = Math.min(3, (this.help?.level ?? 0) + 1) as Help['level'];
    this.help = sayHelp(level, this.factsAboutBest());
    this.show('your-move');
  }

  close(): void {
    this.closing.abort();
  }

  private get isMyTurn(): boolean {
    return this.shown().phase === 'your-move' && !this.closing.signal.aborted;
  }

  private async judge({ uci }: GameMove, isFromGame: boolean): Promise<Verdict> {
    const { end } = this.board;
    // The best move is always good, whatever comes after it. So there is a way on in every position.
    if (end === 'mate' || uci === this.best.line[0]) return this.praiseBest();
    // The engine does not know that a position was on the board before.
    if (end) return judgeMove(this.best, DRAWN, this.terms);
    const verdict = judgeMove(this.best, await this.look(FIRST_LOOK), this.terms, isFromGame);
    if (verdict.isGood || verdict.loss >= DOUBTFUL) return verdict;
    return judgeMove(this.best, await this.look(SECOND_LOOK), this.terms, isFromGame);
  }

  private praiseBest(): Verdict {
    const chance = this.chanceIn(this.best);
    return { isBest: true, isGood: true, chance, loss: 0, played: this.best };
  }

  private async accept({ isBest, chance, played }: Verdict): Promise<void> {
    this.goodMoves++;
    this.praise = isBest ? 'best' : 'good';
    this.help = undefined;
    const { end } = this.board;
    if (end === 'mate') return this.win('mate', 100);
    // A draw was only a good move if there was nothing to win.
    if (end) return this.win('held', DRAW);
    const isMateComing = isNearlyMate(played.score);
    const ending = endingFor(this.goodMoves, chance, this.terms, isMateComing);
    if (!ending) return this.answer(chance);
    if (ending === 'too-hard') return this.letGo(chance);
    this.win(ending, chance);
  }

  private win(kind: Ending['kind'], chance: number): void {
    const { goal } = this.terms;
    this.show('won-back', { good: goal, chance, ending: { kind, clean: this.isClean } });
  }

  /** The game is lost, and it was not the fault of the visitor. Nobody has to go on in such a position. */
  private letGo(chance: number): void {
    this.show('answering', { chance, tooHard: TOO_HARD });
  }

  private stop({ san, uci }: GameMove, { played, chance }: Verdict, isFromGame: boolean): void {
    this.isClean = false;
    const { end, moves } = this.board;
    const facts = this.findFacts(moves, played);
    const answer: Line = { ...facts.played, kind: 'tried' };
    const last = answer.moves[1] ?? answer.moves[0];
    this.show('stopped', {
      fen: last.after,
      lastMove: last.uci,
      chance,
      stop: {
        san,
        uci,
        isFromGame,
        answer,
        text: end && end !== 'mate' ? sayDraw(end, this.terms.side) : sayLoss(facts),
      },
    });
  }

  private async answer(chance: number): Promise<void> {
    this.show('answering', { chance });
    const { opponentRating = USUAL_RATING } = this.start;
    const positions = [this.start.fen, ...this.board.moves.map(({ after }) => after)];
    const options = { rating: opponentRating, rescue: { positions }, signal: this.closing.signal };
    this.board.play(await this.whileOpen(this.engine.reply(this.board.fen, options)));
    const { end } = this.board;
    if (end === 'mate') return this.letGo(0);
    if (end) return this.win('held', DRAW);
    this.best = await this.look(GLANCE);
    const now = this.chanceIn(this.best);
    if (isLost(now)) return this.letGo(now);
    this.show('your-move');
    void this.lookLonger();
  }

  /** The visitor thinks, and so does the engine. Then it knows better what a good move is. */
  private async lookLonger(): Promise<void> {
    this.thinking = new AbortController();
    const { signal } = this.thinking;
    try {
      const best = await this.look({ ...LONG_LOOK, signal });
      if (signal.aborted) return;
      this.best = best;
      this.show('your-move');
    } catch {
      // The first look is enough to go on.
    }
  }

  private async look(options: { depth: number; time: number; signal?: AbortSignal }) {
    const signal = AbortSignal.any([
      this.closing.signal,
      ...(options.signal ? [options.signal] : []),
    ]);
    return this.whileOpen(this.engine.look(this.board.fen, { ...options, signal }));
  }

  /** After `close`, nothing happens any more, whatever still comes from the engine. */
  private async whileOpen<T>(answer: Promise<T>): Promise<T> {
    const found = await answer;
    this.closing.signal.throwIfAborted();
    return found;
  }

  /** If the engine fails, the visitor gets the position back and has lost nothing. */
  private async orGoBack(work: () => Promise<void>): Promise<void> {
    const [before, moves, goodMoves] = [this.shown(), this.board.moves.length, this.goodMoves];
    try {
      await work();
    } catch (error) {
      if (this.closing.signal.aborted) return;
      while (this.board.moves.length > moves) this.board.takeBack();
      this.goodMoves = goodMoves;
      this.shown.set({
        ...before,
        problem: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private show(phase: Phase, more: Partial<RescueState> = {}): void {
    this.shown.set(this.view(phase, more));
  }

  private view(phase: Phase, more: Partial<RescueState> = {}): RescueState {
    const { goal } = this.terms;
    return {
      phase,
      fen: this.board.fen,
      lastMove: this.board.moves.at(-1)?.uci,
      good: Math.min(this.goodMoves, goal - 1),
      goal,
      chance: this.chanceIn(this.best),
      praise: this.praise,
      help: phase === 'your-move' ? this.help : undefined,
      ...more,
    };
  }

  private chanceIn = ({ score }: Evaluation): number => chanceToWin(score, this.terms.side);

  /** The best move in the position on the board */
  private factsAboutBest(): MomentFacts {
    const [uci, ...line] = this.best.line;
    const ply = this.board.moves.length + 1;
    const move = { ply, ...describeMove(this.board.fen, uci) };
    return this.findFacts([...this.board.moves, move], { ...this.best, line });
  }

  /** The last of these moves, compared with the best one */
  private findFacts(moves: GameMove[], played: Evaluation): MomentFacts {
    const [chanceBefore, chanceAfter] = [this.best, played].map(this.chanceIn);
    const mark = judge(this.best, played, this.terms.side) ?? '?!';
    return findFacts(
      { moves },
      { ply: moves.length, mark, chanceBefore, chanceAfter },
      played,
      this.best,
    );
  }
}
