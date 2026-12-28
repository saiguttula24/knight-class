import { chanceToWin } from '../../../../../api/src/chess';
import {
  attackers,
  bestExchange,
  boardOf,
  captureGain,
  isAllowed,
  movesFrom,
  other,
  play,
  reach,
  squareOf,
  squaresOf,
  VALUE,
  type Board,
} from '../../../../../api/src/chess/board';
import { findIdeas } from '../../../../../api/src/chess/ideas';
import { studyLine, type Step } from '../../../../../api/src/chess/study';
import type { Color, Evaluation, Score } from '../../../../../api/src/contract';
import type { Pattern } from '../contract';
import { PATTERNS } from './habits';

/** In hundredths of a pawn: the best move has to be so much better than the second one. */
const CLEARLY = 120;
/** In points of the chance to win: with less than this after the best move, the pupil is lost anyway, */
const LOST = 20;
/** and with more than this after the second move, the pupil is winning anyway. */
const WINNING_ANYWAY = 90;
/** A checkmate in hundredths of a pawn. A near one counts more than one far away. */
const MATE = 10_000;

/** A move on the board, as far as this file needs it */
type Move = Pick<Step, 'before' | 'after' | 'from' | 'to' | 'color' | 'captured'>;

/** The pattern for which the pupil has a chance: one move is clearly the best, and it uses the pattern at once. */
export function chanceIn(fen: string, [best, second]: Evaluation[]): Pattern | undefined {
  // With only one possible move there is nothing to overlook.
  if (!second) return undefined;
  const side = sideToMove(fen);
  const isClear = valueOf(best.score, side) - valueOf(second.score, side) >= CLEARLY;
  const isOpen =
    chanceToWin(best.score, side) >= LOST && chanceToWin(second.score, side) <= WINNING_ANYWAY;
  return isClear && isOpen ? patternOf(fen, best) : undefined;
}

/**
 * The pattern that the first move of the line uses. The finder also names a fork of a piece and a pawn, or a fork by a move
 * that just takes a free piece. That is true, but no teacher would show it as an example.
 */
function patternOf(fen: string, { line, score }: Evaluation): Pattern | undefined {
  const study = studyLine(fen, line, score);
  const found = findIdeas(study).filter(({ at }) => at === 0);
  return PATTERNS.find(
    (pattern) => found.some(({ idea }) => idea === pattern) && SHOWS[pattern](study.steps[0]),
  );
}

/** What has to be on the board for each pattern, whatever the engine thinks of the move */
const SHOWS: Record<Pattern, (move: Move) => boolean> = {
  fork: (move) => !takesAPieceForFree(move) && forksTwoPieces(move),
  pin: takesNextToAPin,
  'discovered-attack': (move) => !takesAPieceForFree(move) && opensALine(move),
};

/** False if no move could use one of the patterns. This needs no engine, and nine of ten positions end here. */
export function mightHoldAChance(fen: string): boolean {
  const board = boardOf(fen);
  return squaresOf(board, sideToMove(fen)).some((from) =>
    movesFrom(board, from).some((to) => showsAPattern(board, from, to)),
  );
}

/** Whether the move uses one of the patterns, as far as the board shows it without the rest of the line */
export function isCandidate(fen: string, uci: string): boolean {
  return showsAPattern(boardOf(fen), squareOf(uci.slice(0, 2)), squareOf(uci.slice(2, 4)));
}

function showsAPattern(before: Board, from: number, to: number): boolean {
  const color = before[from]!.color;
  const move = { before, after: play(before, from, to), from, to, color };
  return PATTERNS.some((pattern) => SHOWS[pattern]({ ...move, captured: before[to]?.kind }));
}

/** Then the move is good because of what it takes, whatever it attacks from there. */
const takesAPieceForFree = ({ before, from, to, captured }: Move): boolean =>
  !!captured && captureGain(before, from, to) >= VALUE.n;

/** The king counts as a piece, a pawn does not. */
function forksTwoPieces({ after, to, color }: Move): boolean {
  const targets = reach(after, to).filter((square) => isWorthTaking(after, to, square, color));
  return targets.length > 1 && bestExchange(after, to, other(color)) <= VALUE.p;
}

function isWorthTaking(board: Board, from: number, square: number, color: Color): boolean {
  const target = board[square];
  if (target?.color !== other(color) || target.kind === 'p') return false;
  return (
    target.kind === 'k' || (isAllowed(board, from, square) && captureGain(board, from, square) > 0)
  );
}

/** The line of another piece to something bigger than a pawn opens because this one moves away. */
function opensALine({ before, after, from, to, color }: Move): boolean {
  const sliders = squaresOf(after, color).filter(
    (square) =>
      square !== to && 'brq'.includes(after[square]!.kind) && reach(before, square).includes(from),
  );
  return sliders.some((slider) => {
    const known = reach(before, slider);
    return reach(after, slider).some(
      (square) => !known.includes(square) && isWorthTaking(after, slider, square, color),
    );
  });
}

/** A piece that protects the square cannot take back, because it is pinned to its king. */
function takesNextToAPin({ after, to, color, captured }: Move): boolean {
  const protectors = captured ? attackers(after, to, other(color)) : [];
  return protectors.some((from) => after[from]!.kind !== 'k' && !isAllowed(after, from, to));
}

const sideToMove = (fen: string): Color => (fen.split(' ')[1] === 'w' ? 'white' : 'black');

/** In hundredths of a pawn, seen by one side */
function valueOf(score: Score, side: Color): number {
  const forWhite = 'cp' in score ? score.cp : Math.sign(score.mate) * MATE - 10 * score.mate;
  return side === 'white' ? forWhite : -forWhite;
}
