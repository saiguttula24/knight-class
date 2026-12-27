import type { Color } from '../contract';
import { VALUE, bestExchange, checkers, other, squaresOf, type Board, type Kind } from './board';
import { NAME, pieces } from './words';

export interface Trade {
  /** What White has taken and Black has not taken back in kind, and the other way round */
  white: Kind[];
  black: Kind[];
  /** New queens, rooks, bishops and knights that are still on the board */
  promoted: Record<Color, Kind[]>;
}

export const points = (kinds: Kind[]): number => kinds.reduce((sum, kind) => sum + VALUE[kind], 0);

/** Positive if White has won material */
export const whiteGain = (trade: Trade): number =>
  points(trade.white) - points(trade.black) + newPoints(trade.promoted.white) - newPoints(trade.promoted.black);

const newPoints = (kinds: Kind[]): number => points(kinds) - kinds.length;

/** Pieces of the same kind cancel each other out, and so do a bishop and a knight. */
export function compare(white: Kind[], black: Kind[]): { white: Kind[]; black: Kind[] } {
  const rest = { white: [...white], black: [...black] };
  const cancel = (one: Kind, two: Kind) => {
    while (rest.white.includes(one) && rest.black.includes(two)) {
      rest.white.splice(rest.white.indexOf(one), 1);
      rest.black.splice(rest.black.indexOf(two), 1);
    }
  };
  for (const kind of ['q', 'r', 'b', 'n', 'p'] as const) cancel(kind, kind);
  cancel('b', 'n');
  cancel('n', 'b');
  return rest;
}

/**
 * True if nothing is in the air: no check, and the side to move has nothing to win by taking.
 * If that side is ahead already, it can only win more, and what it has won so far can be counted.
 */
export function isQuiet(board: Board, toMove: Color, gainOfWhite: number): boolean {
  if (checkers(board, toMove).length > 0) return false;
  if (gainOfWhite * (toMove === 'white' ? 1 : -1) > 0) return true;
  return squaresOf(board, other(toMove)).every((square) => bestExchange(board, square, toMove) <= 0);
}

/** 'White wins a knight for a pawn.' */
export function describeTrade(trade: Trade): string | undefined {
  const gain = whiteGain(trade);
  if (gain === 0) return undefined;
  const winner: Color = gain > 0 ? 'white' : 'black';
  const won = trade[winner];
  const paid = [...trade[other(winner)], ...trade.promoted[other(winner)]];
  const fresh = trade.promoted[winner];
  const parts = [
    fresh.length > 0 ? `gets a new ${fresh.map((kind) => pieces([kind]).slice(2)).join(' and a new ')}` : '',
    won.length > 0 ? `wins ${pieces(won)}` : '',
  ].filter(Boolean);
  return `${NAME[winner]} ${parts.join(' and ')}${paid.length > 0 ? ` for ${pieces(paid)}` : ''}.`;
}

/** 'Black is a pawn ahead.' */
export function describeBalance(board: Board): string {
  const kinds = (color: Color) => squaresOf(board, color).map((square) => board[square]?.kind ?? 'p').filter((kind) => kind !== 'k');
  const rest = compare(kinds('white'), kinds('black'));
  const difference = points(rest.white) - points(rest.black);
  if (rest.white.length === 0 && rest.black.length === 0) return 'Both sides have the same material.';
  const ahead: Color = difference === 0 ? (rest.white.length <= rest.black.length ? 'white' : 'black') : difference > 0 ? 'white' : 'black';
  if (rest[other(ahead)].length === 0) return `${NAME[ahead]} is ${pieces(rest[ahead])} ahead.`;
  const has = `${NAME[ahead]} has ${pieces(rest[ahead])} for ${pieces(rest[other(ahead)])}`;
  return difference === 0 ? `${has}. That is about equal.` : `${has}.`;
}
