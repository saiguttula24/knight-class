import { describeMove } from '../../../../../api/src/chess';
import {
  bestExchange,
  fileOf,
  rankOf,
  squaresOf,
  VALUE,
  type Board,
} from '../../../../../api/src/chess/board';
import { toStep, type Step } from '../../../../../api/src/chess/study';
import type { Evaluation } from '../../../../../api/src/contract';
import type { Compare, CompareOptions } from '../contract';
import { reasonOf, type Reason } from './reason';
import { pointsOf } from './sight';

/** More than there are in nearly every position */
const ALL_MOVES = 80;

/** One move of the opponent, and what the engine thinks about it */
export interface Option {
  uci: string;
  /** For the pupil, in hundredths of a pawn */
  score: number;
  /** What the opponent gives away with it, in hundredths of a pawn */
  cost: number;
  /** The best answer of the pupil and what follows */
  answer: Evaluation;
}

/** All moves of the opponent, the strongest first */
export async function survey(
  compare: Compare,
  fen: string,
  options: Omit<CompareOptions, 'lines'>,
): Promise<Option[]> {
  const seen = await compare(fen, { ...options, lines: ALL_MOVES });
  const best = pointsOf(seen[0].score);
  return seen.map(({ line: [uci, ...line], score, depth }) => ({
    uci,
    score: pointsOf(score),
    cost: pointsOf(score) - best,
    answer: { score, line, depth },
  }));
}

export const stepOf = (fen: string, uci: string): Step => toStep(describeMove(fen, uci));

/** A person can say what the move is good for. */
export const hasPurpose = (step: Step): boolean => reasonOf(step) !== undefined;

/** In pawns: whoever loses more than a pawn at once has left a piece hanging. */
export const A_PIECE = 2;
/** A pinned piece still seems to protect. */
const atFirstSight = () => true;

/** What the pupil seems to win by simply taking something, in pawns, as a person counts it at first sight */
export function looseOf(board: Board): number {
  let most = 0;
  for (const square of squaresOf(board, 'black')) {
    if (board[square]?.kind === 'k') continue;
    most = Math.max(most, bestExchange(board, square, 'white', atFirstSight));
  }
  return most;
}

const LIKING: Record<Reason['kind'], number> = {
  takes: 15,
  castles: 70,
  checks: 10,
  saves: 40,
  attacks: 20,
  protects: 20,
  develops: 20,
  center: 20,
  'keeps-away': 5,
};
/** Until then the pieces come out, and the queen and the rooks wait. */
const OPENING_MOVES = 14;
const HOME = 7;
const EDGE = [0, 7];
const CENTER = [2, 3, 4, 5];

/**
 * How natural a move feels to a person, in hundredths of a pawn. For the engine many moves are equally good, and without
 * this it would move its king and its rook pawns as if they were anything else.
 */
export function likingOf(step: Step): number {
  const { move, piece, from, to, captured } = step;
  const { kind } = piece;
  const reason = reasonOf(step)?.kind;
  const isOpening = Number(move.before.split(' ')[5]) <= OPENING_MOVES;
  const isQuiet = !captured && reason !== 'castles';
  const isAtHome = rankOf(from) === HOME;
  const habits: [isTrue: boolean, points: number][] = [
    ['nb'.includes(kind) && isAtHome && rankOf(to) !== HOME, 35],
    ['nbq'.includes(kind) && !isAtHome && rankOf(to) === HOME, -45],
    [kind === 'n' && EDGE.includes(fileOf(to)), -25],
    [kind === 'k' && isQuiet, -80],
    [kind === 'q' && isQuiet && isOpening, -25],
    [kind === 'r' && isQuiet && isOpening, -30],
    [kind === 'p' && isQuiet && !CENTER.includes(fileOf(from)), -30],
  ];
  const liking = (reason ? LIKING[reason] : 0) + (captured ? 5 * VALUE[captured] : 0);
  return habits.reduce((sum, [isTrue, points]) => sum + (isTrue ? points : 0), liking);
}
