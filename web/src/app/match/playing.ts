import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { other } from '../../../../api/src/chess/board';
import { NAME } from '../../../../api/src/chess/words';
import type { Color } from '../../../../api/src/contract';
import { type BoardView, still } from '../board/board-view';
import { Kings } from '../kings/kings';
import { Match } from '../rescue/match';
import { Stockfish } from '../rescue/stockfish';
import { markCheck } from '../visit/pictures';
import { LEVELS, type Level } from './levels';
import { findMatch, keepMatch } from './unfinished';

/** Where a lost game is: the engine looks at it, it lies on the shelf, or there was nothing to win back. */
export type Fallen = { state: 'looking' } | { state: 'ready'; id: string } | { state: 'nothing' };

/** A game on this page. Nobody judges it, and if the visitor loses, the king goes to the shelf. */
@Injectable({ providedIn: 'root' })
export class Playing {
  private readonly kings = inject(Kings);
  private readonly engine = inject(Stockfish);

  private readonly unfinished = findMatch();
  readonly level = signal<Level>(this.unfinished?.level ?? 'easy');
  readonly side = signal<Color>(this.unfinished?.side ?? 'white');
  readonly match = signal(this.create(this.unfinished?.moves));
  readonly state = computed(() => this.match().state());
  readonly hasBegun = computed(() => this.state().moves.length > 1);
  readonly fallen = signal<Fallen | undefined>(undefined);

  readonly board = computed<BoardView>(() => {
    const { phase, fen, lastMove } = this.state();
    return {
      ...still(fen, `Chess board. You play ${NAME[this.side()]}.`),
      lastMove,
      movable: phase === 'your-move' ? this.side() : null,
      marks: markCheck(fen),
    };
  });

  constructor() {
    effect(() => {
      const { phase, moves } = this.state();
      const isRunning = phase !== 'over' && moves.length > 0;
      keepMatch(isRunning ? { level: this.level(), side: this.side(), moves } : undefined);
    });
  }

  begin(level = this.level(), side = this.side()): void {
    this.level.set(level);
    this.side.set(side);
    this.fallen.set(undefined);
    this.match().close();
    this.match.set(this.create());
  }

  /** The same opponent or another one, from the other side of the board */
  again = (level = this.level()): void => this.begin(level, other(this.side()));

  async play(uci: string): Promise<void> {
    const match = this.match();
    await match.play(uci);
    if (match === this.match()) await this.layDown();
  }

  async giveUp(): Promise<void> {
    this.match().resign();
    await this.layDown();
  }

  /** A lost game goes to the shelf, and the engine looks for the moment to win it back. */
  private async layDown(): Promise<void> {
    const { phase, result } = this.state();
    if (phase !== 'over' || result !== 'lost' || this.fallen()) return;
    const match = this.match();
    this.fallen.set({ state: 'looking' });
    const id = this.kings.addGame(match.toGame(Date.now()));
    const point = await this.kings.prepare(id).catch(() => undefined);
    if (match === this.match())
      this.fallen.set(point ? { state: 'ready', id } : { state: 'nothing' });
  }

  private create(moves?: string[]): Match {
    const { rating } = LEVELS.find(({ level }) => level === this.level())!;
    return new Match({ side: this.side(), rating, moves }, this.engine);
  }
}
