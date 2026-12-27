import { Chess } from 'chess.js';
import type { Color } from '../../../../api/src/contract';
import type { PieceLetter } from '../pieces/shapes';
import { distance } from './geometry';

export interface Placed {
  letter: PieceLetter;
  color: Color;
  square: string;
}

/** A piece that keeps its identity from one position to the next, so it can slide. */
export interface PlacedPiece extends Placed {
  id: number;
  /** Milliseconds for the way to its square */
  slide: number;
  hasMoved: boolean;
}

/** Finds out which piece went where, whatever happened between the two positions. */
export function follow(before: PlacedPiece[], fen: string): PlacedPiece[] {
  const left = [...before];
  const take = (piece: Placed, fits: (old: Placed, piece: Placed) => boolean) => {
    const [nearest] = left
      .filter((old) => fits(old, piece))
      .sort((a, b) => distance(a.square, piece.square) - distance(b.square, piece.square));
    if (nearest) left.splice(left.indexOf(nearest), 1);
    return nearest as PlacedPiece | undefined;
  };

  // Pieces that stay come first. Otherwise a neighbor of the same kind could take their identity.
  const pairs = placedPieces(fen).map((piece) => ({ piece, old: take(piece, isUnmoved) }));
  let lastId = Math.max(0, ...before.map(({ id }) => id));
  return pairs
    .map(({ piece, old }) => {
      old ??= take(piece, isSameKind) ?? take(piece, isPromotion);
      if (!old) return { ...piece, id: ++lastId, slide: 0, hasMoved: false };
      const way = distance(old.square, piece.square);
      return { ...piece, id: old.id, slide: slideTime(way), hasMoved: way > 0 };
    })
    .sort((a, b) => a.id - b.id);
}

const placedPieces = (fen: string): Placed[] =>
  new Chess(fen)
    .board()
    .flat()
    .filter((piece) => piece !== null)
    .map(({ type, color, square }) => ({
      letter: type,
      color: color === 'w' ? 'white' : 'black',
      square,
    }));

const isSameKind = (a: Placed, b: Placed) => a.letter === b.letter && a.color === b.color;

const isUnmoved = (a: Placed, b: Placed) => isSameKind(a, b) && a.square === b.square;

/** Also true for a promotion that is taken back. */
const isPromotion = (a: Placed, b: Placed) =>
  a.color === b.color &&
  (a.letter === 'p') !== (b.letter === 'p') &&
  distance(a.square, b.square) < 2;

const slideTime = (squares: number) => Math.min(260, 180 + 12 * squares);
