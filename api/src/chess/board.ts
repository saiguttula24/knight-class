// A small board for questions that chess.js does not answer: who attacks what, and who wins an exchange.
// It leaves out castling and en passant. Moves of a game are always replayed with chess.js.
import type { Color } from '../contract';

export type Kind = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export interface Piece { readonly kind: Kind; readonly color: Color }
/** 64 squares, a1 is 0, b1 is 1, h8 is 63 */
export type Board = readonly (Piece | undefined)[];

export const VALUE: Record<Kind, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

export const other = (color: Color): Color => (color === 'white' ? 'black' : 'white');
export const fileOf = (square: number): number => square % 8;
export const rankOf = (square: number): number => Math.floor(square / 8);
export const nameOf = (square: number): string => 'abcdefgh'.charAt(fileOf(square)) + (rankOf(square) + 1);
export const squareOf = (name: string): number => 'abcdefgh'.indexOf(name.charAt(0)) + 8 * (Number(name.charAt(1)) - 1);

export function boardOf(fen: string): Board {
  const board: (Piece | undefined)[] = [];
  for (const row of (fen.split(' ')[0] ?? '').split('/').reverse()) {
    for (const sign of row) {
      if (/\d/.test(sign)) board.push(...Array<undefined>(Number(sign)).fill(undefined));
      else board.push({ kind: sign.toLowerCase() as Kind, color: sign < 'a' ? 'white' : 'black' });
    }
  }
  return board;
}

type Step = readonly [file: number, rank: number];
const STRAIGHT: Step[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAGONAL: Step[] = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const JUMPS: Step[] = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const ALL_SQUARES = Array.from({ length: 64 }, (_, square) => square);

function walk(from: number, [file, rank]: Step, most: number): number[] {
  const squares: number[] = [];
  for (let step = 1; step <= most; step++) {
    const x = fileOf(from) + file * step;
    const y = rankOf(from) + rank * step;
    if (x < 0 || x > 7 || y < 0 || y > 7) break;
    squares.push(x + 8 * y);
  }
  return squares;
}

const table = (steps: Step[], most: number): number[][][] =>
  ALL_SQUARES.map((square) => steps.map((step) => walk(square, step, most)).filter((ray) => ray.length > 0));

/** For every square and kind of piece: the paths it can take on an empty board */
const PATHS = {
  n: table(JUMPS, 1),
  b: table(DIAGONAL, 7),
  r: table(STRAIGHT, 7),
  q: table([...STRAIGHT, ...DIAGONAL], 7),
  k: table([...STRAIGHT, ...DIAGONAL], 1),
};
const PAWN_TAKES: Record<Color, number[][]> = {
  white: table([[1, 1], [-1, 1]], 1).map((paths) => paths.flat()),
  black: table([[1, -1], [-1, -1]], 1).map((paths) => paths.flat()),
};

/** Every square that the piece attacks or protects */
export function reach(board: Board, from: number): number[] {
  const piece = board[from];
  if (!piece) return [];
  if (piece.kind === 'p') return PAWN_TAKES[piece.color][from] ?? [];
  const squares: number[] = [];
  for (const path of PATHS[piece.kind][from] ?? []) {
    for (const square of path) {
      squares.push(square);
      if (board[square]) break;
    }
  }
  return squares;
}

/** The pieces of one color that attack or protect a square */
export function attackers(board: Board, square: number, color: Color): number[] {
  const found: number[] = [];
  const look = (paths: number[][], kinds: string) => {
    for (const path of paths) {
      const hit = path.find((step) => board[step]);
      const piece = hit === undefined ? undefined : board[hit];
      if (hit !== undefined && piece?.color === color && kinds.includes(piece.kind)) found.push(hit);
    }
  };
  look(PATHS.r[square] ?? [], 'rq');
  look(PATHS.b[square] ?? [], 'bq');
  look(PATHS.n[square] ?? [], 'n');
  look(PATHS.k[square] ?? [], 'k');
  look((PAWN_TAKES[other(color)][square] ?? []).map((from) => [from]), 'p');
  return found;
}

export function squaresOf(board: Board, color: Color, kind?: Kind): number[] {
  return ALL_SQUARES.filter((square) => {
    const piece = board[square];
    return piece?.color === color && (!kind || piece.kind === kind);
  });
}

export function checkers(board: Board, king: Color): number[] {
  const square = squaresOf(board, king, 'k')[0];
  return square === undefined ? [] : attackers(board, square, other(king));
}

/** The board after a piece went from one square to another. A pawn on the last row becomes a queen. */
export function play(board: Board, from: number, to: number): Board {
  const piece = board[from];
  const next = [...board];
  next[from] = undefined;
  next[to] = piece?.kind === 'p' && (to < 8 || to > 55) ? { kind: 'q', color: piece.color } : piece;
  return next;
}

export const without = (board: Board, square: number): Board => board.map((piece, at) => (at === square ? undefined : piece));

/** False if the move would leave the own king in check */
export function isAllowed(board: Board, from: number, to: number): boolean {
  const piece = board[from];
  return !!piece && checkers(play(board, from, to), piece.color).length === 0;
}

/** Where a piece can go, without castling and en passant */
export const movesFrom = (board: Board, from: number): number[] => targetsFrom(board, from).filter((to) => isAllowed(board, from, to));

/** The same without a look at the own king */
export function targetsFrom(board: Board, from: number): number[] {
  const piece = board[from];
  if (!piece) return [];
  const targets = piece.kind === 'p'
    ? [...pushes(board, from, piece.color), ...reach(board, from).filter((square) => board[square])]
    : reach(board, from);
  return targets.filter((to) => board[to]?.color !== piece.color);
}

export const canMove = (board: Board, color: Color): boolean => squaresOf(board, color).some((from) => movesFrom(board, from).length > 0);

function pushes(board: Board, from: number, color: Color): number[] {
  const step = color === 'white' ? 8 : -8;
  if (board[from + step]) return [];
  const isFirst = rankOf(from) === (color === 'white' ? 1 : 6);
  return isFirst && !board[from + 2 * step] ? [from + step, from + 2 * step] : [from + step];
}

type Rule = (board: Board, from: number, to: number) => boolean;

/** For questions about a side that is in check: what holds once the check is answered? */
export function afterCheck(board: Board, inCheck: Color): Rule {
  const known = checkers(board, inCheck);
  return (now, from, to) => (now[from]?.color === inCheck
    ? checkers(play(now, from, to), inCheck).every((square) => known.includes(square))
    : isAllowed(now, from, to));
}

/** What a capture brings in pawns, if both sides go on taking on that square only as long as it pays. Negative if it costs something. */
export function captureGain(board: Board, from: number, to: number, rule: Rule = isAllowed): number {
  const taker = board[from];
  const victim = board[to];
  if (!taker || !victim) return 0;
  const next = play(board, from, to);
  const promotion = VALUE[next[to]?.kind ?? taker.kind] - VALUE[taker.kind];
  return VALUE[victim.kind] + promotion - bestExchange(next, to, other(taker.color), rule);
}

/** What a side wins at best by taking on a square, 0 if it is better to leave it */
export function bestExchange(board: Board, square: number, by: Color, rule: Rule = isAllowed): number {
  if (!board[square] || board[square]?.color === by) return 0;
  const takers = attackers(board, square, by).sort((a, b) => valueAt(board, a) - valueAt(board, b));
  const first = takers.find((from) => rule(board, from, square));
  return first === undefined ? 0 : Math.max(0, captureGain(board, first, square, rule));
}

export const valueAt = (board: Board, square: number): number => VALUE[board[square]?.kind ?? 'p'];
