import { Chess } from 'chess.js';
import { describeMove } from '../../../../api/src/chess';
import type { Color } from '../../../../api/src/contract';
import { NAMES, type PieceLetter } from '../pieces/shapes';
import type { Placed } from './placement';

const ORDER: PieceLetter[] = ['k', 'q', 'r', 'b', 'n', 'p'];

/** 'White: king g1, rooks a1 and f1, pawn h2. Black: king g8. White to move.' */
export function describePosition(pieces: Placed[], turn: Color): string {
  const side = (color: Color) =>
    ORDER.flatMap((letter) => {
      const squares = pieces
        .filter((piece) => piece.color === color && piece.letter === letter)
        .map(({ square }) => square)
        .sort();
      if (!squares.length) return [];
      return `${NAMES[letter]}${squares.length > 1 ? 's' : ''} ${list(squares)}`;
    }).join(', ');
  return `White: ${side('white')}. Black: ${side('black')}. ${nameOf(turn)} to move.`;
}

/** Says what happened between two positions, for somebody who does not see the board. */
export function describeChange(before: string, after: string): string {
  const move = findMove(before, after);
  if (move) return `${nameOf(turnOf(before))}'s move: ${describeMove(before, move).text}`;
  if (findMove(after, before)) return `Move taken back. ${nameOf(turnOf(after))} to move.`;
  return `New position. ${nameOf(turnOf(after))} to move.`;
}

export const turnOf = (fen: string): Color => (fen.split(' ')[1] === 'w' ? 'white' : 'black');

/** 'a1, c1 and f3' */
export const list = (words: string[]): string =>
  words.length < 2 ? words.join() : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;

const nameOf = (color: Color) => (color === 'white' ? 'White' : 'Black');

const findMove = (before: string, after: string): string | undefined =>
  new Chess(before).moves({ verbose: true }).find((move) => isSamePosition(move.after, after))?.lan;

/** Compares the pieces and the side to move, the counters may differ. */
const isSamePosition = (a: string, b: string) => a.split(' ', 2).join() === b.split(' ', 2).join();
