import { signal, type Signal, type WritableSignal } from '@angular/core';
import { chanceToWin } from '../../../../api/src/chess';
import type { Color } from '../../../../api/src/contract';
import type { PlayedGame } from '../games/game';
import { GameBoard } from './game-board';
import type { RescueEngine } from './rescue-engine';
import { isNearlyMate } from './rules';

export interface MatchState {
  phase: 'your-move' | 'answering' | 'over';
  fen: string;
  lastMove?: string;
  /** UCI, from the starting position */
  moves: string[];
  result?: 'won' | 'lost' | 'drawn';
  ending?: 'mate' | 'resigned' | 'draw';
  /** The engine does not work. A sentence for the visitor, who has the position back and can make the move again. */
  problem?: string;
}

export interface MatchOptions {
  side: Color;
  rating: number;
  /** Goes on with a game that was saved */
  moves?: string[];
}

const GLANCE = { depth: 10, time: 60 };
/** In points of the chance to win for the visitor: from here on the opponent has no hope, */
const HOPELESS = 98;
/** and he gives up if that does not change until his next turn. */
const TURNS_WITHOUT_HOPE = 2;

/** A whole game against the opponent of the rescues, for people without an account at a chess site. He only plays, and helps nobody. */
export class Match {
  readonly state: Signal<MatchState>;
  private readonly shown: WritableSignal<MatchState>;
  private readonly board: GameBoard;
  private readonly closing = new AbortController();
  private turnsWithoutHope = 0;

  constructor(
    private readonly options: MatchOptions,
    private readonly engine: RescueEngine,
  ) {
    this.board = new GameBoard(options.moves ?? []);
    this.shown = signal(this.view('your-move'));
    this.state = this.shown.asReadonly();
    void this.goOn();
  }

  async play(uci: string): Promise<void> {
    if (this.shown().phase !== 'your-move' || this.closing.signal.aborted) return;
    if (this.board.play(uci)) await this.goOn();
  }

  resign(): void {
    if (this.shown().phase === 'over') return;
    this.close();
    this.finish('lost', 'resigned');
  }

  /** For the shelf, when it is over */
  toGame(playedAt: number): PlayedGame {
    const { moves, result, ending } = this.shown();
    if (!result || !ending) throw new Error('This game is not over yet.');
    const { side, rating } = this.options;
    const id = `here:${playedAt}`;
    return {
      id,
      from: 'here',
      side,
      opponent: 'Computer',
      opponentRating: rating,
      moves,
      result,
      ending,
      playedAt,
    };
  }

  close(): void {
    this.closing.abort();
  }

  /** Whatever comes next: the end, the visitor or the opponent */
  private async goOn(): Promise<void> {
    const { end, toMove } = this.board;
    const isMyTurn = toMove === this.options.side;
    if (end === 'mate') return this.finish(isMyTurn ? 'lost' : 'won', 'mate');
    if (end) return this.finish('drawn', 'draw');
    if (isMyTurn) return this.show('your-move');
    this.show('answering');
    try {
      await this.answer();
    } catch (error) {
      if (!this.closing.signal.aborted) this.giveBack(error);
    }
  }

  private async answer(): Promise<void> {
    const { signal } = this.closing;
    const isGivingUp = await this.hasNoHope();
    signal.throwIfAborted();
    if (isGivingUp) return this.finish('won', 'resigned');
    const uci = await this.engine.reply(this.board.fen, { rating: this.options.rating, signal });
    signal.throwIfAborted();
    this.board.play(uci);
    await this.goOn();
  }

  private async hasNoHope(): Promise<boolean> {
    const { signal } = this.closing;
    const { score } = await this.engine.look(this.board.fen, { ...GLANCE, signal });
    const isLost = chanceToWin(score, this.options.side) >= HOPELESS;
    this.turnsWithoutHope = isLost ? this.turnsWithoutHope + 1 : 0;
    return this.turnsWithoutHope >= TURNS_WITHOUT_HOPE && !isNearlyMate(score);
  }

  /** The visitor can make the same move again. Before the first move there is nothing to give back. */
  private giveBack(error: unknown): void {
    const problem = error instanceof Error ? error.message : String(error);
    this.board.takeBack();
    const isMyTurn = this.board.toMove === this.options.side;
    this.shown.set({ ...this.view(isMyTurn ? 'your-move' : 'answering'), problem });
  }

  private finish(result: MatchState['result'], ending: MatchState['ending']): void {
    this.shown.set({ ...this.view('over'), result, ending });
  }

  private show(phase: MatchState['phase']): void {
    this.shown.set(this.view(phase));
  }

  private view(phase: MatchState['phase']): MatchState {
    const { fen, moves } = this.board;
    return { phase, fen, lastMove: moves.at(-1)?.uci, moves: moves.map(({ uci }) => uci) };
  }
}
