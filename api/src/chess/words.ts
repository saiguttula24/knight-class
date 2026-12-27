import type { Color } from '../contract';
import { nameOf, type Board, type Kind } from './board';

export const PIECE: Record<Kind, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
export const NAME: Record<Color, string> = { white: 'White', black: 'Black' };

const NUMBER = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
export const number = (count: number): string => NUMBER[count] ?? String(count);
export const times = (count: number): string => (count === 1 ? 'once' : count === 2 ? 'twice' : `${number(count)} times`);

/** 'a, b and c' */
export const list = (parts: string[]): string =>
  (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`);

/** 'a rook and two pawns' */
export function pieces(kinds: Kind[]): string {
  const order: Kind[] = ['q', 'r', 'b', 'n', 'p'];
  return list(order.flatMap((kind) => {
    const count = kinds.filter((one) => one === kind).length;
    if (count === 0) return [];
    return [count === 1 ? `a ${PIECE[kind]}` : `${number(count)} ${PIECE[kind]}s`];
  }));
}

/** 'knight on f6' */
export const pieceOn = (board: Board, square: number): string => `${PIECE[board[square]?.kind ?? 'p']} on ${nameOf(square)}`;

/** "White's queen on d1 and the knight on g1" */
export const piecesOf = (owner: string, board: Board, squares: number[]): string =>
  list(squares.map((square, index) => `${index === 0 ? owner : 'the'} ${pieceOn(board, square)}`));

/** "White's", or 'your' if the pupil has these pieces */
export const theirs = (owner: Color, me?: Color): string => (owner === me ? 'your' : `${NAME[owner]}'s`);

export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
