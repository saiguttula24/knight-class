import {
  afterCheck,
  attackers,
  bestExchange,
  captureGain,
  isAllowed,
  movesFrom,
  play,
  reach,
  squaresOf,
  targetsFrom,
  VALUE,
  without,
  type Board,
} from '../../../../../api/src/chess/board';
import type { Pattern } from '../contract';
import { A_PIECE, looseOf } from './options';

interface Move {
  from: number;
  to: number;
}

/** A move of the opponent after which the pupil seems to have the pattern. Only the engine knows whether it works. */
export interface Prospect {
  offer: Move;
  use: Move;
  /** What the pupil seems to win, in pawns */
  gain: number;
}

type Use = Pick<Prospect, 'use' | 'gain'>;

const FINDERS: Record<Pattern, (board: Board) => Use[]> = {
  fork: findForks,
  pin: findPins,
  'discovered-attack': findDiscoveries,
};

/**
 * Looks at every pair of moves on the board alone, which is much faster than the engine. Black is to move. A move that
 * simply hangs a piece gives no chance for a pattern, only for a present.
 */
export function findProspects(board: Board, pattern: Pattern): Prospect[] {
  return squaresOf(board, 'black').flatMap((from) =>
    movesFrom(board, from).flatMap((to) => {
      const next = play(board, from, to);
      const [best] = settle(next, FINDERS[pattern](next), pattern).sort((a, b) => b.gain - a.gain);
      return best && looseOf(next) < A_PIECE ? [{ offer: { from, to }, ...best }] : [];
    }),
  );
}

/** Keeps what wins something after the best answer, and more than simply taking a piece. A pin is used by taking, so nothing is left to check. */
function settle(board: Board, uses: Use[], pattern: Pattern): Use[] {
  if (pattern === 'pin' || uses.length === 0) return uses;
  const simple = bestCapture(board);
  return uses
    .map(({ use }) => ({ use, gain: gainOf(board, use) }))
    .filter(({ gain }) => gain >= 1 && gain > simple);
}

/** What the pupil wins with a move if the opponent then finds the answer that loses the least, in pawns */
function gainOf(board: Board, { from, to }: Move): number {
  const taken = valueOn(board, to);
  const next = play(board, from, to);
  let least = Infinity;
  for (const own of squaresOf(next, 'black').reverse()) {
    for (const target of targetsFrom(next, own)) {
      const loss = bestCapture(play(next, own, target)) - valueOn(next, target);
      if (loss >= least || !isAllowed(next, own, target)) continue;
      least = loss;
      if (taken + least < 1) return 0;
    }
  }
  return least === Infinity ? 0 : taken + least;
}

/** The most that the pupil can win by simply taking something, in pawns */
function bestCapture(board: Board): number {
  let best = 0;
  for (const square of squaresOf(board, 'black')) {
    if (board[square]!.kind !== 'k') best = Math.max(best, bestExchange(board, square, 'white'));
  }
  return best;
}

const valueOn = (board: Board, square: number): number => {
  const piece = board[square];
  return piece ? VALUE[piece.kind] : 0;
};

const isBlack = (board: Board, square: number): boolean => board[square]?.color === 'black';

/** Pieces that the piece on this square can take next with a profit. The king counts as nothing, but he has to run. */
function threatsOf(board: Board, from: number): { square: number; gain: number }[] {
  const threats: { square: number; gain: number }[] = [];
  const own = valueOn(board, from);
  for (const square of reach(board, from)) {
    const piece = board[square];
    if (piece?.color !== 'black' || piece.kind === 'p') continue;
    const value = VALUE[piece.kind];
    if (piece.kind === 'k') {
      threats.push({ square, gain: 0 });
      continue;
    }
    if (attackers(board, square, 'black').length === 0) threats.push({ square, gain: value });
    else if (value > own) threats.push({ square, gain: value - own });
  }
  return threats;
}

/** Then the move is good because of what it takes, and nobody would show it as an example of the pattern. */
const takesAPiece = (board: Board, from: number, to: number): boolean =>
  captureGain(board, from, to) >= VALUE.n;

/** What the opponent wins by taking the piece that has just moved */
const riskOf = (board: Board, square: number): number =>
  bestExchange(board, square, 'black', afterCheck(board, 'black'));

function findForks(board: Board): Use[] {
  const uses: Use[] = [];
  for (const from of squaresOf(board, 'white')) {
    for (const to of targetsFrom(board, from)) {
      const next = play(board, from, to);
      if (reach(next, to).filter((square) => isBlack(next, square)).length < 2) continue;
      const threats = threatsOf(next, to);
      if (threats.length < 2 || takesAPiece(board, from, to)) continue;
      if (riskOf(next, to) > 0 || !isAllowed(board, from, to)) continue;
      const gains = threats.map(({ gain }) => gain).sort((a, b) => b - a);
      const isCheck = threats.some(({ square }) => next[square]!.kind === 'k');
      uses.push({
        use: { from, to },
        gain: valueOn(board, to) + (isCheck ? gains[0] : gains[1]),
      });
    }
  }
  return uses;
}

/** A piece on the line of a bishop, rook or queen, and what stands behind it */
function findScreens(board: Board): { slider: number; front: number; behind: number }[] {
  return squaresOf(board, 'white')
    .filter((slider) => 'brq'.includes(board[slider]!.kind))
    .flatMap((slider) => {
      const seen = reach(board, slider);
      return seen
        .filter((front) => board[front])
        .flatMap((front) => {
          const behind = reach(without(board, front), slider).find(
            (square) => board[square] && !seen.includes(square),
          );
          return behind === undefined || !isBlack(board, behind) ? [] : [{ slider, front, behind }];
        });
    });
}

function findPins(board: Board): Use[] {
  return findScreens(board)
    .filter(({ front, behind }) => isBlack(board, front) && board[behind]!.kind === 'k')
    .flatMap(({ front }) =>
      reach(board, front)
        .filter((to) => isBlack(board, to) && board[to]!.kind !== 'k')
        .flatMap((to) =>
          attackers(board, to, 'white')
            .filter((from) => isAllowed(board, from, to))
            .map((from) => ({ use: { from, to }, gain: captureGain(board, from, to) }))
            .filter(
              ({ use, gain }) => gain > 0 && captureGain(board, use.from, to, () => true) < gain,
            ),
        ),
    );
}

function findDiscoveries(board: Board): Use[] {
  const uses: Use[] = [];
  for (const { slider, front, behind } of findScreens(board)) {
    if (
      board[front]!.color !== 'white' ||
      board[front]!.kind === 'k' ||
      board[behind]!.kind === 'p'
    )
      continue;
    const isCheck = board[behind]!.kind === 'k';
    const prize = isCheck ? 0 : captureGain(without(board, front), slider, behind);
    if (!isCheck && prize <= 0) continue;
    for (const to of targetsFrom(board, front)) {
      const next = play(board, front, to);
      if (!reach(next, slider).includes(behind) || takesAPiece(board, front, to)) continue;
      const taken = valueOn(board, to);
      const own = Math.max(
        0,
        ...threatsOf(next, to)
          .filter(({ square }) => square !== behind)
          .map(({ gain }) => gain),
      );
      const givesCheck = threatsOf(next, to).some(({ square }) => next[square]!.kind === 'k');
      const risk = riskOf(next, to);
      const gain = isCheck
        ? taken + own - risk
        : Math.min(taken - risk + prize, taken + (givesCheck ? prize : own));
      if (gain > 0 && isAllowed(board, front, to)) uses.push({ use: { from: front, to }, gain });
    }
  }
  return uses;
}

const TENSION: Record<Pattern, (board: Board) => number> = {
  fork: (board) =>
    squaresOf(board, 'white')
      .flatMap((from) => targetsFrom(board, from).map((to) => ({ from, to })))
      .filter(({ from, to }) => {
        const next = play(board, from, to);
        return (
          reach(next, to).filter((square) => isBlack(next, square) && next[square]!.kind !== 'p')
            .length > 1
        );
      })
      .reduce((sum, { to }) => sum + (attackers(board, to, 'black').length === 0 ? 1 : 0.3), 0),
  pin: (board) =>
    findScreens(board)
      .filter(({ front, behind }) => isBlack(board, front) && board[behind]!.kind === 'k')
      .reduce(
        (sum, { front }) =>
          sum +
          1 +
          reach(board, front).filter(
            (to) => isBlack(board, to) && attackers(board, to, 'white').length > 0,
          ).length,
        0,
      ),
  'discovered-attack': (board) =>
    findScreens(board).filter(
      ({ slider, front, behind }) =>
        board[front]!.color === 'white' &&
        board[behind]!.kind !== 'p' &&
        (VALUE[board[behind]!.kind] > VALUE[board[slider]!.kind] ||
          attackers(board, behind, 'black').length === 0),
    ).length,
};

/** How much of the pattern is on the board already: pins that stand, lines that wait to be opened, squares with two targets */
export const tensionOf = (board: Board, pattern: Pattern): number =>
  Math.min(3, TENSION[pattern](board));
