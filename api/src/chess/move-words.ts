import type { LineMove } from '../contract';
import { Chess, type Move } from 'chess.js';
import { boardOf, canMove } from './board';
import { NAME, PIECE } from './words';

/** One move in plain words */
export const describeMove = (fen: string, uci: string): LineMove => nextMove(new Chess(fen), uci);

/** Plays the move on the given board and describes it */
export function nextMove(chess: Chess, uci: string): LineMove {
  const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.slice(4) || undefined });
  return {
    san: move.san,
    uci: move.lan,
    color: move.color === 'w' ? 'white' : 'black',
    text: `${whatHappens(move)}${ending(chess, move)}`,
    before: move.before,
    after: move.after,
  };
}

function whatHappens(move: Move): string {
  if (move.isKingsideCastle() || move.isQueensideCastle()) return castling(move);
  if (move.isEnPassant()) {
    return `The pawn on ${move.from} takes the pawn on ${move.to.charAt(0)}${move.from.charAt(1)} in passing (en passant) and lands on ${move.to}`;
  }
  const mover = moverOf(move);
  const target = move.captured ? `takes the ${PIECE[move.captured]} on ${move.to}` : `goes to ${move.to}`;
  return `${mover} ${target}${move.promotion ? ` and becomes a ${PIECE[move.promotion]}` : ''}`;
}

/** Names the square where the piece comes from if there could be a doubt */
function moverOf(move: Move): string {
  const isPawnTaking = move.piece === 'p' && move.captured;
  const isOneOfTwo = /^[QRBN][a-h1-8]{1,2}x?[a-h][1-8]/.test(move.san);
  return isPawnTaking || isOneOfTwo ? `The ${PIECE[move.piece]} on ${move.from}` : `The ${PIECE[move.piece]}`;
}

function castling(move: Move): string {
  const rank = move.from.charAt(1);
  const [side, king, rook] = move.isKingsideCastle() ? ['kingside', 'g', 'f'] : ['queenside', 'c', 'd'];
  return `${NAME[move.color === 'w' ? 'white' : 'black']} castles ${side}: the king goes to ${king}${rank} and the rook to ${rook}${rank}`;
}

function ending(chess: Chess, move: Move): string {
  if (move.san.endsWith('#')) return '. Checkmate.';
  // chess.js alone would list every legal move first, which takes much longer
  if (!canMove(boardOf(move.after), move.color === 'w' ? 'black' : 'white') && chess.isStalemate()) return '. Stalemate, so the game is a draw.';
  if (!move.san.endsWith('+')) return '.';
  return move.isKingsideCastle() || move.isQueensideCastle() ? ', and that is check.' : ' with check.';
}
