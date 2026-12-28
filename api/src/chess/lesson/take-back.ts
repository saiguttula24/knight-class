import type { Color } from '../../contract';
import { attackers, bestExchange, boardOf, captureGain, isAllowed, movesFrom, nameOf, other, play, reach, squaresOf, valueAt, type Board } from '../board';
import { mateInOne } from '../danger';
import { pinOn } from '../ideas';
import { describeMove } from '../move-words';
import type { Step } from '../study';
import { pieceOn, piecesOf, theirs } from '../words';

/**
 * Everybody asks this first when a protected piece is taken: why does nobody take back? `line` goes on after the capture.
 * Undefined if somebody does, or if the board alone shows no reason.
 */
export function whyNotTakeBack({ after: board, to, color, captured, move }: Step, line: Step[], me: Color): string | undefined {
  if (!captured || line.length === 0 || line.some((step) => step.to === to)) return undefined;
  const loser = other(color), gain = bestExchange(board, to, loser);
  const [from] = attackers(board, to, loser).filter((square) => isAllowed(board, square, to)).sort((a, b) => valueAt(board, a) - valueAt(board, b));
  if (gain <= 0 || from === undefined) return undefined;

  const start = `If ${theirs(loser, me)} ${pieceOn(board, from)} takes back,`;
  const pin = pinOn(board, from);
  if (pin && pin.pinner !== to) return `${start} ${theirs(color, me)} ${pieceOn(board, pin.pinner)} takes ${theirs(loser, me)} ${pieceOn(board, pin.behind)}.`;

  const { after } = describeMove(move.after, nameOf(from) + nameOf(to));
  const mate = mateInOne(after, color);
  if (mate) return `${start} ${mate.san} is checkmate.`;
  const fork = findFork(boardOf(after), color, gain);
  return fork && `${start} ${describeMove(after, fork.uci).san} attacks ${piecesOf(theirs(loser, me), fork.board, fork.targets)} at the same time.`;
}

/** A move that attacks two pieces at once and wins at least so much, if nobody can take the piece that moves */
function findFork(board: Board, by: Color, least: number): { uci: string; board: Board; targets: number[] } | undefined {
  for (const from of squaresOf(board, by)) {
    for (const to of movesFrom(board, from)) {
      const next = play(board, from, to);
      const isSafe = squaresOf(next, other(by)).every((square) => !movesFrom(next, square).includes(to));
      const worth = (square: number) => (next[square]?.kind === 'k' ? Infinity : captureGain(next, to, square));
      const targets = reach(next, to).filter((square) => next[square] && next[square]?.color !== by && worth(square) >= least).sort((a, b) => worth(b) - worth(a));
      if (isSafe && targets.length > 1) return { uci: nameOf(from) + nameOf(to), board: next, targets };
    }
  }
  return undefined;
}
