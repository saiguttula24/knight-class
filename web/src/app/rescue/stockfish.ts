import { inject, Injectable } from '@angular/core';
import { chanceToWin, describeMove } from '../../../../api/src/chess';
import type { Evaluation } from '../../../../api/src/contract';
import type { Engine, SearchOptions } from '../engine/engine';
import { SharedEngine } from '../engine/shared-engine';
import { chooseMove, FINISHER, isFarAhead, strengthOf, type Strength } from './opponent';
import type { ReplyOptions, RescueEngine } from './rescue-engine';

/** All moves for a player who may choose any of them, and the best ones for a player who sees more */
const LINES = { beginner: 60, expert: 12 };
const GLANCE = { depth: 10, time: 60 };
/** Milliseconds. A person needs a moment for an answer, and the eye wants to see the own move first. */
const PACE = 250;
/** In points of the chance to win: in a rescue he does not give away more than this with one move, because it should be a game, */
const MOST = 25;
/** and he does not win more than this, because then the engine had called a bad move of the visitor a good one. */
const LEAST = -10;
/** A position that was on the board before is worse than most mistakes, but sometimes there is nothing else. */
const AGAIN = 50;
const MOST_TRIES = 4;

/** The engine at full strength, and the same engine as an opponent who plays like a person */
@Injectable({ providedIn: 'root', useFactory: () => new Stockfish() })
export class Stockfish implements RescueEngine {
  /** A script outside of the page brings its own engine. */
  constructor(private readonly engine: Engine = inject(SharedEngine)) {}

  look = (fen: string, options: SearchOptions): Promise<Evaluation> =>
    this.engine.evaluate(fen, options);

  async reply(fen: string, options: ReplyOptions): Promise<string> {
    const [move] = await Promise.all([this.choose(fen, options), pause(PACE)]);
    return move;
  }

  private async choose(fen: string, { rating, rescue, signal }: ReplyOptions): Promise<string> {
    const strength = strengthOf(rating);
    let seen = await this.see(fen, strength, signal);
    if (!rescue && isFarAhead(fen, seen)) {
      return chooseMove(fen, await this.see(fen, FINISHER, signal), FINISHER).line[0];
    }
    if (!rescue) return chooseMove(fen, seen, strength).line[0];

    const before = await this.look(fen, { ...GLANCE, signal });
    const tried: { move: string; unfairness: number }[] = [];
    while (tried.length < MOST_TRIES && seen.length > 0) {
      const chosen = chooseMove(fen, seen, strength);
      const [move] = chosen.line;
      const { after, color } = describeMove(fen, move);
      const { score } = await this.look(after, { ...GLANCE, signal });
      const loss = chanceToWin(before.score, color) - chanceToWin(score, color);
      const isOld = rescue.positions.some((position) => isSame(position, after));
      const unfairness = isOld ? AGAIN : Math.max(0, loss - MOST, LEAST - loss);
      if (unfairness === 0) return move;
      tried.push({ move, unfairness });
      seen = seen.filter((one) => one !== chosen);
    }
    return tried.reduce((a, b) => (b.unfairness < a.unfairness ? b : a)).move;
  }

  /** What a person of this strength sees in a position */
  private see(fen: string, { depth }: Strength, signal?: AbortSignal): Promise<Evaluation[]> {
    const lines = depth > 2 ? LINES.expert : LINES.beginner;
    return this.engine.compare(fen, { depth, lines, isFresh: true, signal });
  }
}

/** The same pieces, the same side to move and the same rights, whatever the counters say */
const isSame = (one: string, two: string): boolean => positionOf(one) === positionOf(two);
const positionOf = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');

const pause = (time: number): Promise<void> => new Promise((end) => setTimeout(end, time));
