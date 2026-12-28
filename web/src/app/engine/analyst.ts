import { inject, Injectable, signal } from '@angular/core';
import {
  chanceToWin,
  describeLine,
  describeMove,
  pickMoments,
  withHindsight,
} from '../../../../api/src/chess';
import type { Evaluation, Game, Line } from '../../../../api/src/contract';
import { SharedEngine } from './shared-engine';

export interface Progress {
  /** Positions that have an evaluation */
  done: number;
  total: number;
  /** All positions are done, and the engine looks deeper at the biggest mistakes */
  closer: boolean;
}

const FIRST_LOOK = { depth: 12, time: 300 };
const CLOSER_LOOK = { depth: 16, time: 1000 };
const TRY = { depth: 16, time: 900 };
/** Milliseconds for each of the two looks at a whole game. A slow phone gets shallower answers, not a longer wait. */
const PATIENCE = { firstLook: 24_000, closerLook: 14_000 };

/** A move counts as good if it gives away less than this many points of the chance to win, */
const TOLERANCE = 5;
/** or if it leaves no doubt about the win, like the best move. */
const CLEARLY_WON = 90;

/** Lets the engine look at games and at the moves a pupil tries. */
@Injectable({ providedIn: 'root' })
export class Analyst {
  private readonly engine = inject(SharedEngine);
  private readonly state = signal<Progress | null>(null);
  readonly progress = this.state.asReadonly();
  private latest?: AbortSignal;

  /**
   * Evaluates every position, from the starting position to the last one, then looks deeper at the biggest mistakes.
   * `onEvaluation` can come twice for the same index. Throws an EngineError with a sentence for the visitor.
   */
  async analyze(
    game: Game,
    onEvaluation: (index: number, evaluation: Evaluation) => void,
    signal: AbortSignal,
  ): Promise<Evaluation[]> {
    this.latest = signal;
    const positions = [game.moves[0].before, ...game.moves.map(({ after }) => after)];
    const total = positions.length;
    const evaluations: Evaluation[] = [];
    const look = async (index: number, options: { depth: number; time: number }) => {
      evaluations[index] = await this.engine.evaluate(positions[index], { ...options, signal });
      onEvaluation(index, evaluations[index]);
    };

    try {
      const time = Math.min(FIRST_LOOK.time, Math.floor(PATIENCE.firstLook / total));
      for (let index = 0; index < total; index++) {
        this.state.set({ done: index, total, closer: false });
        await look(index, { depth: FIRST_LOOK.depth, time });
      }

      this.state.set({ done: total, total, closer: true });
      const end = performance.now() + PATIENCE.closerLook;
      const checked = new Set<number>();
      while (performance.now() < end) {
        // Again after every check, because a closer look can clear one move and accuse another.
        const ply = findMistakes(game, evaluations).find((ply) => !checked.has(ply));
        if (!ply) break;
        checked.add(ply);
        for (const index of [ply - 1, ply]) {
          if (evaluations[index].depth < CLOSER_LOOK.depth) await look(index, CLOSER_LOOK);
        }
      }
      return withHindsight(game, evaluations);
    } finally {
      // A cancelled analysis ends a moment later, when the next one may be running already.
      if (this.latest === signal) this.state.set(null);
    }
  }

  /** What the engine thinks about a move that a pupil tries. `best` is the evaluation of the position before it. */
  async tryMove(
    fen: string,
    uci: string,
    best: Evaluation,
  ): Promise<{ line: Line; isGood: boolean }> {
    const { after, color: side } = describeMove(fen, uci);
    const answer =
      uci === best.line[0]
        ? { score: best.score, line: best.line.slice(1) }
        : await this.engine.evaluate(after, TRY);
    const line = describeLine(fen, [uci, ...answer.line], 'tried', answer.score, side);
    const [chance, bestChance] = [answer, best].map(({ score }) => chanceToWin(score, side));
    const winsAsWell = Math.min(chance, bestChance) >= CLEARLY_WON;
    return { line, isGood: chance > bestChance - TOLERANCE || winsAsWell };
  }
}

/** The moves that would be chosen for a lesson, for both sides */
const findMistakes = (game: Game, evaluations: Evaluation[]): number[] =>
  (['white', 'black'] as const)
    .flatMap((side) => pickMoments(game, evaluations, side))
    .map(({ ply }) => ply);
