import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Chess } from 'chess.js';
import type { Evaluation } from '../../../../api/src/contract';
import { Coach } from '../coach/coach';
import type { PlayedGame } from '../games/game';
import type { Player } from '../games/players';
import type { King, ShelfKing } from '../kings/king';
import { Kings, type Search } from '../kings/kings';
import type { OurKing } from '../kings/ours';
import { Stockfish } from '../rescue/stockfish';
import type { TurningPoint } from '../rescue/turning-point';

// A page without a server, without the chess sites and without an engine

/** White is far ahead and plays 12. h3. The engine likes every move of White, except 12. g4. */
const MOVES =
  'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 f3g5 d7d5 e4d5 f6d5 g5f7 e8f7 d1f3 f7e6 b1c3 c6b4 a2a3 b4c2 e1d1 c2a1 c4d5 e6d6 h2h3 a1b3';
export const PLY = 23;
export const GOOD = 'c3e4';
export const BAD = 'g2g4';

export const game = (id: string): PlayedGame => ({
  id,
  from: 'lichess',
  side: 'white',
  opponent: id,
  moves: MOVES.split(' '),
  result: 'lost',
  ending: 'resigned',
});

const point: TurningPoint = {
  ply: PLY,
  kind: 'winning',
  chanceBefore: 98,
  chanceAfter: 60,
  best: { score: { cp: 1500 }, line: [GOOD], depth: 16 },
};

export const king = (id: string, more: Partial<ShelfKing> = {}): ShelfKing => ({
  game: game(id),
  look: 'ready',
  point,
  remembered: 0,
  standing: 'down',
  isNew: false,
  ...more,
});

export class FakeShelf {
  readonly shelf = signal<ShelfKing[]>([]);
  readonly players = signal<Player[]>([]);
  readonly search = signal<Search>({ state: 'idle' });
  /** What the page has asked for */
  readonly prepared: string[] = [];
  readonly recalled: [string, boolean][] = [];

  refresh = async () => {};
  prepare = async (id: string) => void this.prepared.push(id);
  wonBack = (id: string, ending: King['ending']) =>
    this.change(id, { standing: 'up', wonBackAt: 1, ending });
  addOurs = ({ game: { id } }: OurKing) =>
    this.shelf.update((kings) => [king(id, { standing: 'up', wonBackAt: 1 }), ...kings]);
  recall(id: string, isRight: boolean): void {
    this.recalled.push([id, isRight]);
    this.change(id, { standing: 'up' });
  }
  private change = (id: string, more: Partial<ShelfKing>) =>
    this.shelf.update((kings) =>
      kings.map((one) => (one.game.id === id ? { ...one, ...more } : one)),
    );
}

export class FakeEngine {
  /** Positions that it has looked at */
  readonly looked: string[] = [];
  /** Milliseconds until it is awake */
  sleep = 0;

  look = async (fen: string): Promise<Evaluation> => {
    this.looked.push(fen);
    if (this.sleep) await new Promise((end) => setTimeout(end, this.sleep));
    this.sleep = 0;
    const cp = fen.includes('/6P1/') ? -900 : 1500;
    return { score: { cp }, line: [anyMove(fen)].filter(Boolean), depth: 16 };
  };
  reply = async (fen: string): Promise<string> => anyMove(fen);
}

export const anyMove = (fen: string): string => new Chess(fen).moves({ verbose: true })[0]?.lan;

/** Opens the page at an address, with these kings on the shelf */
export function openPage(hash = '', kings: ShelfKing[] = []) {
  history.replaceState(null, '', `/${hash}`);
  const [shelf, engine] = [new FakeShelf(), new FakeEngine()];
  shelf.shelf.set(kings);
  TestBed.configureTestingModule({
    providers: [
      { provide: Kings, useValue: shelf },
      { provide: Stockfish, useValue: engine },
      {
        provide: Coach,
        useValue: { isAbout: () => true, facts: () => [], lesson: () => undefined },
      },
    ],
  });
  return { shelf, engine };
}
