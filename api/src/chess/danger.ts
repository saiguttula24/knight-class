import type { Color } from '../contract';
import { Chess } from 'chess.js';
import {
  afterCheck, attackers, bestExchange, boardOf, canMove, checkers, nameOf, other, play, squaresOf, targetsFrom, valueAt, type Board,
} from './board';
import { pieceOn, piecesOf, theirs, times } from './words';

/** Pieces of one color that the other side can take with a profit, the most expensive loss first */
export function piecesInDanger(board: Board, color: Color): number[] {
  const rule = afterCheck(board, color);
  const loss = (square: number) => bestExchange(board, square, other(color), rule);
  return squaresOf(board, color)
    .filter((square) => board[square]?.kind !== 'k' && loss(square) > 0)
    .sort((a, b) => loss(b) - loss(a));
}

/** Why a piece can be taken with a profit: 'is attacked twice and protected only once' */
export function whyInDanger(board: Board, square: number, me?: Color): string {
  const owner = board[square]?.color ?? 'white';
  const rule = afterCheck(board, owner);
  const by = attackers(board, square, other(owner)).filter((from) => rule(board, from, square));
  const sorted = [...by].sort((a, b) => valueAt(board, a) - valueAt(board, b));
  const whose = theirs(other(owner), me);
  const named = piecesOf(whose, board, by);
  const [cheapest] = sorted;
  if (attackers(board, square, owner).length === 0) return `is attacked by ${named} and not protected`;
  if (cheapest === undefined) return 'is in danger';
  if (valueAt(board, cheapest) < valueAt(board, square)) return `is attacked by ${whose} ${pieceOn(board, cheapest)}, which is worth less`;
  const taken = play(board, cheapest, square);
  if (!attackers(taken, square, owner).some((from) => rule(taken, from, square))) return `is attacked by ${named}, and nothing can take back`;
  const [attacks, protections] = [countTakers(board, square, other(owner)), countTakers(board, square, owner)];
  if (attacks > protections) return `is attacked ${times(attacks)} and protected ${protections === 1 ? 'only ' : ''}${times(protections)}`;
  return `is attacked by ${named}, and taking back would cost even more`;
}

/** Counts the pieces that stand behind another one on the same line as well */
function countTakers(board: Board, square: number, color: Color): number {
  const found = attackers(board, square, color);
  if (found.length === 0) return 0;
  return found.length + countTakers(board.map((piece, at) => (found.includes(at) ? undefined : piece)), square, color);
}

/** The move that gives checkmate at once, if this side was to move */
export function mateInOne(fen: string, side: Color): { san: string; from: number; to: number } | undefined {
  const board = boardOf(fen);
  const [pieces, , castling] = fen.split(' ');
  for (const from of squaresOf(board, side)) {
    for (const to of targetsFrom(board, from)) {
      const next = play(board, from, to);
      if (checkers(next, other(side)).length === 0 || checkers(next, side).length > 0 || canMove(next, other(side))) continue;
      const chess = new Chess(`${pieces} ${side.charAt(0)} ${castling} - 0 1`);
      const move = chess.move({ from: nameOf(from), to: nameOf(to), promotion: 'q' });
      if (chess.isCheckmate()) return { san: move.san, from, to };
    }
  }
  return undefined;
}
