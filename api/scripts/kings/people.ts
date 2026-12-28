import { describeMove } from '../../src/chess';
import { purposes } from '../../src/chess/purpose';
import { toStep } from '../../src/chess/study';
import type { GameMove, LineMove, Score } from '../../src/contract';
import type { Engine } from '../../../web/src/app/engine/engine';
import { habit } from './habits';

/** How a player sees the board */
interface Eyes {
  /** So many half-moves they look ahead. The engine still counts every exchange to its end. */
  depth: number;
  /** In hundredths of a pawn: moves that differ by less than this are about the same to them. */
  doubt: number;
}

const EYES = {
  beginner: { depth: 2, doubt: 65 },
  casual: { depth: 3, doubt: 55 },
  club: { depth: 4, doubt: 45 },
  strong: { depth: 5, doubt: 32 },
} satisfies Record<string, Eyes>;
export type Level = keyof typeof EYES;
export const LEVELS = Object.keys(EYES) as Level[];

/** The engine stops at a depth and never at a time, so that the same kings come out on every computer. */
export const NO_LIMIT = 900_000;
const MOST_THOUGHTS = 20;
/** A checkmate in hundredths of a pawn. A near one counts more than one far away. */
const MATE = 5000;

export interface Thought {
  uci: string;
  /** What the player thinks of the move, in hundredths of a pawn from their side */
  value: number;
}

/** What comes to the mind of a player in this position, what they like most first. `last` is the move of the opponent. */
export async function think(fen: string, level: Level, engine: Engine, last?: GameMove): Promise<Thought[]> {
  const seen = await engine.compare(fen, { depth: EYES[level].depth, lines: MOST_THOUGHTS, isFresh: true, time: NO_LIMIT });
  const before = last && toStep({ ...last, text: '' });
  const sign = fen.split(' ')[1] === 'w' ? 1 : -1;
  const thoughts = seen.map(({ line: [uci], score }) => {
    const liking = 'cp' in score ? habit(toStep(describeMove(fen, uci)), before) : 0;
    return { uci, value: valueOf(score) * sign + liking };
  });
  return thoughts.sort((one, two) => two.value - one.value);
}

const valueOf = (score: Score): number =>
  ('cp' in score ? score.cp : Math.sign(score.mate) * (MATE - 100 * Math.min(Math.abs(score.mate), 20)));

/** How often the player would play each of these moves. One that looks better by the doubt is played e times as often. */
export function chancesOf(thoughts: Thought[], level: Level): number[] {
  const [first] = thoughts;
  const weights = thoughts.map(({ value }) => Math.exp((value - first.value) / EYES[level].doubt));
  const sum = weights.reduce((total, weight) => total + weight, 0);
  return weights.map((weight) => weight / sum);
}

/** Mostly what the player likes best, and not always */
export function choose(thoughts: Thought[], level: Level, random: () => number): string {
  const chances = chancesOf(thoughts, level);
  let rest = random();
  const chosen = thoughts.find((_, index) => (rest -= chances[index]) <= 0) ?? thoughts[0];
  return chosen.uci;
}

/** Whether a person can say why they played this move */
export function hasReason(move: LineMove): boolean {
  const step = toStep(move);
  return !!step.captured || move.san.endsWith('+') || purposes(step, step.color).length > 0;
}
