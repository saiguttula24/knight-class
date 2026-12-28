import { signal } from '@angular/core';
import { Chess } from 'chess.js';
import { chanceToWin } from '../../../../api/src/chess';
import type { Score } from '../../../../api/src/contract';
import type { PlayedGame } from '../games/game';
import type { Compare } from './contract';
import type { Point } from './line';

interface Spot {
  game: number;
  ply: number;
}

/**
 * Draws the games in the moment in which they are read. Every answer of the engine about a position of a game becomes
 * a point of its line, so the page shows real work and not a film of it.
 */
export class LiveLines {
  /** For every game the points that are known so far, as the ply and the chance to win of the pupil */
  readonly lines = signal<Point[][]>([]);
  /** So many answers the engine has given */
  readonly looked = signal(0);

  private readonly spots = new Map<string, Spot[]>();
  private readonly scores = new Map<string, Score>();
  private indexed = 0;

  constructor(private readonly games: PlayedGame[]) {
    this.lines.set(games.map(() => []));
  }

  watch(compare: Compare): Compare {
    return async (fen, options) => {
      const found = await compare(fen, options);
      const key = keyOf(fen);
      this.looked.update((count) => count + 1);
      this.scores.set(key, found[0].score);
      if (!this.spots.has(key) && this.indexed < this.games.length) this.index(this.indexed++);
      else this.spots.get(key)?.forEach((spot) => this.draw(spot, found[0].score));
      return found;
    };
  }

  private draw({ game, ply }: Spot, score: Score): void {
    const point: Point = [ply, chanceToWin(score, this.games[game].side)];
    this.lines.update((lines) =>
      lines.map((line, at) => (at === game ? withPoint(line, point) : line)),
    );
  }

  /**
   * To replay a game takes some milliseconds. Games are read one after the other, so each one waits for its turn.
   * Its first positions can be known already, because many games begin with the same moves.
   */
  private index(game: number): void {
    const chess = new Chess();
    const note = (ply: number) => {
      const key = keyOf(chess.fen());
      this.spots.set(key, [...(this.spots.get(key) ?? []), { game, ply }]);
      const known = this.scores.get(key);
      if (known) this.draw({ game, ply }, known);
    };
    note(0);
    this.games[game].moves.forEach((uci, at) => {
      chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      note(at + 1);
    });
  }
}

/** Without the counters, because the same position can come after a different number of moves. */
const keyOf = (fen: string): string => fen.split(' ').slice(0, 3).join(' ');

/** A second look at a position replaces the first one. */
const withPoint = (line: Point[], point: Point): Point[] =>
  [...line.filter(([ply]) => ply !== point[0]), point].sort((a, b) => a[0] - b[0]);
