import type { Color } from '../../../../api/src/contract';

/** A place on the drawn board: columns from the left, rows from the top. */
export interface Spot {
  x: number;
  y: number;
}

const FILES = 'abcdefgh';
const EIGHT = [0, 1, 2, 3, 4, 5, 6, 7];

export function spotOf(square: string, orientation: Color): Spot {
  const file = FILES.indexOf(square[0]);
  const rank = Number(square[1]) - 1;
  return orientation === 'white' ? { x: file, y: 7 - rank } : { x: 7 - file, y: rank };
}

/** The square that covers a place. Outside of the board there is none. */
export function squareAt({ x, y }: Spot, orientation: Color): string | undefined {
  const [column, row] = [Math.floor(x), Math.floor(y)];
  if (!(column in EIGHT && row in EIGHT)) return undefined;
  return orientation === 'white' ? `${FILES[column]}${8 - row}` : `${FILES[7 - column]}${row + 1}`;
}

/** The squares row by row, as the viewer sees them. */
export const rowsOf = (orientation: Color): string[][] =>
  EIGHT.map((y) => EIGHT.map((x) => squareAt({ x, y }, orientation)!));

export function distance(a: string, b: string): number {
  const [from, to] = [spotOf(a, 'white'), spotOf(b, 'white')];
  return Math.hypot(to.x - from.x, to.y - from.y);
}

export const isLight = (square: string): boolean =>
  (FILES.indexOf(square[0]) + Number(square[1])) % 2 === 0;
