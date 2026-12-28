import { VALUE, fileOf, rankOf, squaresOf } from '../../src/chess/board';
import type { Step } from '../../src/chess/study';

type Habit = [isTrue: boolean | undefined, points: number];

/** Until then the pieces come out and the king looks for a safe place. */
const OPENING_MOVES = 14;
const ROOK_AND_KNIGHT_FILES = [0, 1, 6, 7], CENTER_FILES = [3, 4], EDGE_FILES = [0, 7];

/**
 * What people like and what they avoid, in hundredths of a pawn. For the engine many moves are equally good, and without
 * habits it moves its king and its rook pawns as if they were anything else. `last` is the move of the opponent.
 */
export function habit(step: Step, last?: Step): number {
  const { move, to, piece, before, captured } = step;
  const hasQueens = [...squaresOf(before, 'white', 'q'), ...squaresOf(before, 'black', 'q')].length > 0;
  const isCastling = move.san.startsWith('O');
  const always: Habit[] = [
    [!!captured, 15],
    [move.san.endsWith('+'), 15],
    // They nearly always take back.
    [last?.captured && last.to === to, 40],
    // As long as there are queens, the king stays at home.
    [piece.kind === 'k' && !isCastling && hasQueens && !captured, -70],
  ];
  const isOpening = Number(move.before.split(' ')[5]) <= OPENING_MOVES;
  return sum([...always, ...(isOpening ? inTheOpening(step, isCastling) : [])]);
}

function inTheOpening({ piece: { kind, color }, from, to, before, captured }: Step, isCastling: boolean): Habit[] {
  const home = color === 'white' ? 0 : 7;
  const atHome = squaresOf(before, color).filter((square) => rankOf(square) === home && VALUE[before[square]!.kind] === VALUE.n);
  return [
    [isCastling, 70],
    ['nb'.includes(kind) && rankOf(from) === home, 45],
    ['nbq'.includes(kind) && rankOf(to) === home, -45],
    [kind === 'p' && ROOK_AND_KNIGHT_FILES.includes(fileOf(from)), -35],
    [kind === 'p' && CENTER_FILES.includes(fileOf(from)), 15],
    [kind === 'q' && !captured, -25],
    [kind === 'r' && atHome.length > 1, -40],
    [kind === 'n' && EDGE_FILES.includes(fileOf(to)), -25],
  ];
}

const sum = (habits: Habit[]): number => habits.reduce((total, [isTrue, points]) => total + (isTrue ? points : 0), 0);
