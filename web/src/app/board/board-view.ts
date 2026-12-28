import type { Color, LineMove } from '../../../../api/src/contract';
import type { Arrow, SquareMark } from './board';

/** Everything the board needs to draw one picture */
export interface BoardView {
  fen: string;
  lastMove?: string;
  arrows: Arrow[];
  marks: SquareMark[];
  /** The square or the move that the board leads to */
  guide?: string;
  /** Who may move, if anybody */
  movable: Color | null;
  /** For screen readers */
  label: string;
}

/** A position that nobody can change */
export const still = (fen: string, label: string): BoardView => ({
  fen,
  label,
  arrows: [],
  marks: [],
  movable: null,
});

export const arrow = (uci: string, kind: Arrow['kind']): Arrow => ({
  from: uci.slice(0, 2),
  to: uci.slice(2, 4),
  kind,
});
export const targetOf = (uci: string): string => uci.slice(2, 4);

/** The position after a move of a line, with the move marked */
export const afterMove = (move: LineMove): BoardView => ({
  ...still(move.after, `Chess board. ${move.text}`),
  lastMove: move.uci,
});
