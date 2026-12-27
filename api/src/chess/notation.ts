import type { Chess, Move, PieceSymbol } from 'chess.js';

const CASTLING = /^[o0]-?[o0](-?[o0])?[+#]*$/i;
const MOVE = /^([KQRBNP])?([a-h])?([1-8])?[x:-]?([a-h][1-8])(?:=?([QRBN]))?[+#]*$/;

/** All legal moves that a move text can mean. It accepts what people write: 'Nf3', 'Ng1-f3', 'g1f3', 'nf3', '0-0', 'e8Q', 'e:d5'. */
export function movesNamed(chess: Chess, text: string): Move[] {
  const castling = CASTLING.exec(text);
  if (castling) {
    return chess.moves({ verbose: true, piece: 'k' })
      .filter((move) => (castling[1] ? move.isQueensideCastle() : move.isKingsideCastle()));
  }
  for (const reading of readings(text)) {
    const moves = legalMoves(chess, reading);
    if (moves.length > 0) return moves;
  }
  return [];
}

/** As it is written first: 'bxc3' is a pawn move, and a bishop move only if no pawn can take. */
function readings(text: string): string[] {
  const small = text.toLowerCase().replace(/=?([qrbn])([+#]*)$/, (_, piece: string, sign: string) => piece.toUpperCase() + sign);
  return [text, small, small.charAt(0).toUpperCase() + small.slice(1)];
}

function legalMoves(chess: Chess, text: string): Move[] {
  const [, letter, file, rank, to, promotion] = MOVE.exec(text) ?? [];
  if (!to) return [];
  const piece = letter ? letter.toLowerCase() as PieceSymbol : file && rank ? undefined : 'p';
  return chess.moves({ verbose: true, piece }).filter((move) =>
    move.to === to
    && (!file || move.from.startsWith(file))
    && (!rank || move.from.endsWith(rank))
    && (!move.promotion || move.promotion === (promotion?.toLowerCase() ?? 'q')));
}
