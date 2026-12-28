import {
  attackers,
  bestExchange,
  fileOf,
  nameOf,
  rankOf,
  reach,
  squareOf,
  targetsFrom,
  VALUE,
  type Board,
} from '../../../../../api/src/chess/board';
import type { Step } from '../../../../../api/src/chess/study';
import { PIECE, pieceOn } from '../../../../../api/src/chess/words';

/** What a move of the opponent is good for at first sight. It is true on the board, but it does not have to be wise. */
export interface Reason {
  kind:
    | 'takes'
    | 'castles'
    | 'checks'
    | 'saves'
    | 'attacks'
    | 'protects'
    | 'develops'
    | 'center'
    | 'keeps-away';
  text: string;
}

const HOME = 7;
const CENTER = ['d4', 'e4', 'd5', 'e5'].map(squareOf);

/** The most important reason, undefined if a person could not name one */
export function reasonOf(step: Step): Reason | undefined {
  const { move, piece, captured, from, to } = step;
  const mine = `My ${PIECE[piece.kind]}`;
  if (captured) {
    return { kind: 'takes', text: `${mine} takes your ${PIECE[captured]} on ${nameOf(to)}.` };
  }
  if (move.san.startsWith('O')) {
    return { kind: 'castles', text: 'I castle, and my king leaves the middle.' };
  }
  if (move.san.endsWith('+')) return { kind: 'checks', text: `${mine} gives check.` };
  return savesItself(step) ?? touchesAPiece(step) ?? findsItsPlace(step);
}

function savesItself({ piece, from, to, before, after }: Step): Reason | undefined {
  const wasInDanger = piece.kind !== 'p' && bestExchange(before, from, 'white') > 0;
  if (!wasInDanger || bestExchange(after, to, 'white') > 0) return undefined;
  const [attacker] = attackers(before, from, 'white');
  const name = PIECE[before[attacker]?.kind ?? 'p'];
  if (piece.kind === 'k') {
    return { kind: 'saves', text: `Your ${name} gave check, so my king moves away.` };
  }
  return {
    kind: 'saves',
    text: `Your ${name} attacked my ${PIECE[piece.kind]}, so it moves away.`,
  };
}

function touchesAPiece(step: Step): Reason | undefined {
  const { piece, to, before, after } = step;
  const mine = `My ${PIECE[piece.kind]}`;
  const reached = newlyReached(step);
  const attacked = reached.find((square) => isTempting(after, to, square));
  if (attacked !== undefined) {
    return { kind: 'attacks', text: `${mine} attacks your ${pieceOn(after, attacked)}.` };
  }
  const helped = reached.find((square) => needsHelp(before, square));
  if (helped === undefined) return undefined;
  return { kind: 'protects', text: `${mine} protects my ${pieceOn(after, helped)}.` };
}

/** Pieces that the moved piece touches now and did not touch before, the most valuable first */
function newlyReached({ before, after, from, to }: Step): number[] {
  const known = reach(before, from);
  const valueOn = (square: number) => VALUE[after[square]?.kind ?? 'p'];
  return reach(after, to)
    .filter((square) => after[square] && after[square].kind !== 'k' && !known.includes(square))
    .sort((a, b) => valueOn(b) - valueOn(a));
}

/** A piece of the pupil that is worth as much as the attacker, or that nothing protects */
function isTempting(board: Board, from: number, square: number): boolean {
  const [own, target] = [board[from], board[square]];
  if (!own || target?.color !== 'white') return false;
  const isBig = target.kind !== 'p' && VALUE[target.kind] >= VALUE[own.kind];
  return isBig || attackers(board, square, 'white').length === 0;
}

/** An own piece that is attacked at least as often as it was protected */
function needsHelp(before: Board, square: number): boolean {
  if (before[square]?.color !== 'black') return false;
  const attacks = attackers(before, square, 'white').length;
  return attacks > 0 && attacks >= attackers(before, square, 'black').length;
}

function findsItsPlace(step: Step): Reason | undefined {
  const { piece, from, to, after } = step;
  const mine = `My ${PIECE[piece.kind]}`;
  if (piece.kind === 'r') return findsAFile(step);
  if ('nbq'.includes(piece.kind) && rankOf(from) === HOME && rankOf(to) !== HOME) {
    return { kind: 'develops', text: `${mine} comes into the game.` };
  }
  if (piece.kind !== 'p') return undefined;
  if (CENTER.includes(to)) return { kind: 'center', text: `${mine} goes to the center.` };
  const visitor = visitorOf(after, to);
  if (!visitor) return undefined;
  const { name, square } = visitor;
  return { kind: 'keeps-away', text: `${mine} keeps your ${name} away from ${square}.` };
}

function findsAFile({ from, to, after }: Step): Reason | undefined {
  const file = fileOf(to);
  const pawns = after.filter((piece, square) => piece?.kind === 'p' && fileOf(square) === file);
  if (file === fileOf(from) || pawns.some((pawn) => pawn?.color === 'black')) return undefined;
  const kind = pawns.length === 0 ? 'open' : 'half-open';
  return { kind: 'develops', text: `My rook goes to the ${kind} ${nameOf(to).charAt(0)}-file.` };
}

/** A bishop or knight of the pupil that could go to a square which this pawn guards now */
function visitorOf(board: Board, pawn: number): { name: string; square: string } | undefined {
  for (const square of reach(board, pawn).filter((one) => !board[one])) {
    for (const kind of ['b', 'n'] as const) {
      const isVisiting = board.some(
        (piece, from) =>
          piece?.kind === kind &&
          piece.color === 'white' &&
          targetsFrom(board, from).includes(square),
      );
      if (isVisiting) return { name: PIECE[kind], square: nameOf(square) };
    }
  }
  return undefined;
}
