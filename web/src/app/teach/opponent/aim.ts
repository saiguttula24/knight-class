import {
  boardOf,
  fileOf,
  nameOf,
  rankOf,
  squareOf,
  type Kind,
} from '../../../../../api/src/chess/board';
import { capital, list, PIECE } from '../../../../../api/src/chess/words';
import type { Pattern, Plan } from '../contract';
import type { Sight } from './sight';

/** What the opponent works for: a move of the pupil that does not work yet */
export interface Aim extends Plan {
  pattern: Pattern;
  /** The piece of the pupil that should move */
  piece: Kind;
  /** 'I want your knight on c7, where it attacks my king and my rook.' */
  wish: string;
  /** 'I still want your knight on c7.' */
  reminder: string;
  /** 'your knight can go to c7 and attack my king and my rook' */
  chance: string;
  /** Squares that have to be empty, so that the pieces of the pupil get there and see what they attack */
  way: string[];
  /** Pieces that already stand where the plan needs them. Without one of them it is over. */
  needs: { square: string; isWhite: boolean; kind: Kind }[];
  /** The same plan as soon as the piece has made one move more, if it needs two */
  next?: Aim;
}

/** `first` is the move that the piece still has to make before the one in the plan. */
export function aimOf(sight: Sight, first?: { from: string; to: string }): Aim {
  const { pattern, links, study } = sight;
  const step = study.steps[0];
  const [via, to] = [nameOf(step.from), nameOf(step.to)];
  const from = first?.to === via ? first.from : via;
  const targets = pattern === 'pin' ? [links[0][1], links[1][1]] : links.map(([, one]) => one);
  const roads = [[from, via], [via, to], ...links];
  return {
    pattern,
    piece: step.piece.kind,
    from,
    to,
    targets: [...new Set(targets)],
    ...wordsFor(sight, from),
    needs: needsOf(sight, from),
    way: roads.flatMap(([one, two]) => between(one, two)).filter((square) => square !== to),
    ...(from !== via && { next: aimOf(sight) }),
  };
}

function wordsFor(
  { pattern, links, study }: Sight,
  from: string,
): Pick<Aim, 'wish' | 'reminder' | 'chance'> {
  const { after, before, piece, captured, to: target } = study.steps[0];
  const nameOn = (square: string, board = after) => PIECE[board[squareOf(square)]?.kind ?? 'p'];
  const mover = `your ${PIECE[piece.kind]}`;
  const to = nameOf(target);
  if (pattern === 'fork') {
    const targets = myPieces(links.map(([, square]) => nameOn(square)));
    return {
      wish: `I want ${mover} on ${to}, where it attacks ${targets}.`,
      reminder: `I still want ${mover} on ${to}.`,
      chance: `${mover} can ${captured ? `take my ${PIECE[captured]} on` : 'go to'} ${to} and attack ${targets}`,
    };
  }
  if (pattern === 'pin') {
    const [pinner, pinned] = links[0];
    const stuck = `my ${nameOn(pinned)} on ${pinned}`;
    return {
      wish: `I want you to take on ${to} with ${mover}. ${capital(stuck)} cannot take back, because your ${nameOn(pinner)} pins it to my king.`,
      reminder: `I still want you to take on ${to}.`,
      chance: `${mover} can take my ${nameOn(to, before)} on ${to}, and ${stuck} cannot take back`,
    };
  }
  const [slider, behind] = links[0];
  const attack = `your ${nameOn(slider)} behind it attacks my ${nameOn(behind)} on ${behind}`;
  const via = nameOf(study.steps[0].from);
  const wish = `${mover} to ${from === via ? `leave ${via}` : `go to ${via} and to leave it again`}`;
  return {
    wish: `I want ${wish}. Then ${attack}.`,
    reminder: `I still want ${wish}.`,
    chance: `${mover} can leave ${via}, and ${attack}`,
  };
}

/** 'my king and both my rooks' */
function myPieces(names: string[]): string {
  const count = (name: string) => names.filter((one) => one === name).length;
  return list(
    [...new Set(names)].map((name) => (count(name) > 1 ? `both my ${name}s` : `my ${name}`)),
  );
}

/** The pieces of the pupil and the own king. What the opponent still wants to bring there does not count. */
function needsOf({ study, links }: Sight, from: string): Aim['needs'] {
  const { before, piece, from: via } = study.steps[0];
  const others = new Set(links.flat().filter((square) => square !== nameOf(via)));
  const needs = [...others].flatMap((square) => {
    const other = before[squareOf(square)];
    const isWhite = other?.color === 'white';
    return other && (isWhite || other.kind === 'k') ? [{ square, isWhite, kind: other.kind }] : [];
  });
  return [{ square: from, isWhite: true, kind: piece.kind }, ...needs];
}

/** The squares between two others on one line, none if they are not on one line */
export function between(one: string, two: string): string[] {
  const [a, b] = [squareOf(one), squareOf(two)];
  const [files, rows] = [fileOf(b) - fileOf(a), rankOf(b) - rankOf(a)];
  const isLine = files === 0 || rows === 0 || Math.abs(files) === Math.abs(rows);
  if (!isLine) return [];
  const length = Math.max(Math.abs(files), Math.abs(rows)) - 1;
  const step = Math.sign(files) + 8 * Math.sign(rows);
  return Array.from({ length: Math.max(0, length) }, (_, index) => nameOf(a + step * (index + 1)));
}

/** The opponent would describe both plans with the same words, and they have a target in common. */
export const isSameAim = (one: Aim, two: Aim): boolean =>
  one.reminder === two.reminder && one.targets.some((target) => two.targets.includes(target));

/** What the plan needs and is not there any more, for example the bishop that should pin something */
export function missingFor({ needs }: Aim, fen: string): Aim['needs'] {
  const board = boardOf(fen);
  return needs.filter(({ square, isWhite, kind }) => {
    const piece = board[squareOf(square)];
    return piece?.kind !== kind || (piece.color === 'white') !== isWhite;
  });
}

/** Every piece that the plan needs is there, and no other piece of the pupil stands on the square. */
export const isPossible = (aim: Aim, fen: string): boolean =>
  missingFor(aim, fen).length === 0 && boardOf(fen)[squareOf(aim.to)]?.color !== 'white';

/** The plan after the last move of the pupil: maybe the piece has already come closer. */
export const goOn = (aim: Aim, fen: string): Aim =>
  aim.next && isPossible(aim.next, fen) ? aim.next : aim;
