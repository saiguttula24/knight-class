import { DEFAULT_POSITION } from 'chess.js';
import {
  attackers,
  boardOf,
  isAllowed,
  nameOf,
  other,
  play,
  squareOf,
  squaresOf,
  targetsFrom,
  type Board,
  type Kind,
} from '../../../../api/src/chess/board';
import type { Color } from '../../../../api/src/contract';

const MOVE = /^([KQRBN]?)([a-h]?)([1-8]?)x?([a-h][1-8])(?:=([QRBN]))?[+#]?$/;
const CASTLING = /^O-O(-O)?[+#]?$/;

/** With fewer moves a game has hardly begun, and the API takes no longer ones. */
export const hasGoodLength = (moves: string[]): boolean => moves.length >= 8 && moves.length <= 300;

/**
 * Both sites write 'Nf3', everything else here needs 'g1f3'. Undefined if a move is not possible or the length is not good.
 * chess.js takes 15 ms for a game on a laptop, so 30 games would freeze a phone for seconds. This takes less than one.
 */
export function toUci(moves: string[]): string[] | undefined {
  if (!hasGoodLength(moves)) return undefined;
  const replay = new Replay();
  const played: string[] = [];
  for (const move of moves) {
    const uci = replay.move(move);
    if (!uci) return undefined;
    played.push(uci);
  }
  return played;
}

/** Plays a game through from the starting position. */
class Replay {
  private board = boardOf(DEFAULT_POSITION);
  private toMove: Color = 'white';
  /** A pawn that has just gone two steps, and the square it went over */
  private jump?: { pawn: number; over: number };
  /** Squares where something has moved. A king or a rook that has moved cannot castle. */
  private readonly touched = new Set<number>();

  move(text: string): string | undefined {
    const castling = CASTLING.exec(text);
    return castling ? this.castle(castling[1] !== undefined) : this.step(text);
  }

  private step(text: string): string | undefined {
    const [, letter, file, rank, target, promotion] = MOVE.exec(text) ?? [];
    if (!target) return undefined;
    const kind = (letter || 'p').toLowerCase() as Kind;
    const to = squareOf(target);
    const board = this.boardFor(kind, to);
    const [from, another] = squaresOf(board, this.toMove, kind).filter((square) => {
      const name = nameOf(square);
      const isMeant = name.startsWith(file) && name.endsWith(rank);
      return isMeant && targetsFrom(board, square).includes(to) && isAllowed(board, square, to);
    });
    const isLastRow = kind === 'p' && (to < 8 || to > 55);
    if (from === undefined || another !== undefined || isLastRow !== Boolean(promotion))
      return undefined;

    const next = [...play(board, from, to)];
    if (promotion) next[to] = { kind: promotion.toLowerCase() as Kind, color: this.toMove };
    const isJump = kind === 'p' && Math.abs(to - from) === 16;
    this.finish(next, [from, to], isJump ? { pawn: to, over: (from + to) / 2 } : undefined);
    return nameOf(from) + target + (promotion?.toLowerCase() ?? '');
  }

  /** En passant takes a pawn as if it had gone only one step, so for this move it stands there. */
  private boardFor(kind: Kind, to: number): Board {
    const isEnPassant = kind === 'p' && to === this.jump?.over;
    return isEnPassant ? play(this.board, this.jump!.pawn, to) : this.board;
  }

  private castle(isLong: boolean): string | undefined {
    const king = this.toMove === 'white' ? 4 : 60;
    const [rook, step] = isLong ? [king - 4, -1] : [king + 3, 1];
    const [over, to] = [king + step, king + 2 * step];
    const between = isLong ? [over, to, rook + 1] : [over, to];
    const isPossible =
      ![king, rook].some((square) => this.touched.has(square)) &&
      !between.some((square) => this.board[square]) &&
      ![king, over, to].some((square) => attackers(this.board, square, other(this.toMove)).length);
    if (!isPossible) return undefined;
    this.finish(play(play(this.board, king, to), rook, over), [king, rook]);
    return nameOf(king) + nameOf(to);
  }

  private finish(board: Board, touched: number[], jump?: Replay['jump']): void {
    this.board = board;
    this.jump = jump;
    touched.forEach((square) => this.touched.add(square));
    this.toMove = other(this.toMove);
  }
}
