import type { Color, Idea } from '../contract';
import {
  attackers, bestExchange, captureGain, checkers, isAllowed, movesFrom, nameOf, other, play, rankOf, reach, squaresOf, valueAt, without,
  type Board,
} from './board';
import { whyInDanger } from './danger';
import { describeTrade } from './material';
import type { Step, Study } from './study';
import { NAME, PIECE, capital, list, pieceOn, piecesOf, theirs } from './words';

export interface Found {
  idea: Idea;
  text: string;
  /** The move of the line that uses the idea, 0 for the first one */
  at: number;
}

/** One move of the side that wins, and everything a finder needs to judge it */
interface Look {
  study: Study;
  at: number;
  step: Step;
  board: Board;
  winner: Color;
  loser: Color;
  me?: Color;
  /** 'your' or "Black's" */
  their: string;
  our: string;
}

type Finder = (look: Look) => string | undefined;

const MATE_IDEAS: [Idea, Finder][] = [
  ['mate', sayMate], ['back-rank', backRank], ['double-check', doubleCheck], ['discovered-attack', discoveredCheck],
  ['removes-defender', removesDefender], ['check', firstCheck],
];
const MATERIAL_IDEAS: [Idea, Finder][] = [
  ['double-check', doubleCheck], ['fork', fork], ['skewer', skewer], ['discovered-attack', discoveredAttack], ['pin', pin],
  ['removes-defender', removesDefender], ['trapped-piece', trappedPiece], ['hanging-piece', hangingPiece], ['promotion', promotion],
  ['wins-material', winsMaterial], ['check', firstCheck],
];
/** 'exf2+ is check' keeps its small letter, because a capital letter would name a piece */
const STARTS_WITH_A_PAWN_MOVE = /^[a-h](x[a-h])?[1-8]/;
/** Worth a name even if the line of the engine ends before anything is taken */
const OPEN_IDEAS: [Idea, Finder][] = [['fork', fork], ['trapped-piece', trappedPiece]];

/**
 * Finds out why a line wins. An idea counts only if the line really uses it, so every finder looks at what is taken later.
 * `me` is the pupil, who reads 'your knight' instead of "White's knight", and 'the knight' if the opponent just moved it.
 */
export function findIdeas(study: Study, me?: Color): Found[] {
  const { mate, steps, settled, open } = study;
  const winner = study.winner ?? open;
  if (!winner) return [];
  const loser = other(winner);
  const looks = steps.slice(open ? -1 : 0, open ? undefined : settled).filter(({ color }) => color === winner).map((step): Look =>
    ({ study, at: steps.indexOf(step), step, board: step.after, winner, loser, me, their: theirs(loser, me), our: me === loser ? 'the' : theirs(winner, me) }));
  return (mate ? MATE_IDEAS : open ? OPEN_IDEAS : MATERIAL_IDEAS).flatMap(([idea, find]) => {
    for (const look of looks) {
      const text = find(look);
      if (text) return [{ idea, text: STARTS_WITH_A_PAWN_MOVE.test(text) ? text : capital(text), at: look.at }];
    }
    return [];
  });
}

/** The later move that takes the piece on a square, if neither that piece nor the taker moved in between. A known taker can take its time. */
function takenLater({ study, at, winner }: Look, square: number, by?: number): Step | undefined {
  for (const step of study.steps.slice(at + 1, at + (by === undefined ? 5 : 9))) {
    if (step.to === square) return step.color === winner && (by === undefined || step.from === by) ? step : undefined;
    if (step.from === square || step.from === by || step.to === by) return undefined;
  }
  return undefined;
}

const isWorthTaking = (board: Board, from: number, square: number): boolean =>
  board[square]?.kind === 'k' || (isAllowed(board, from, square) && captureGain(board, from, square) > 0);

// ---------------------------------------------------------------- mate

function sayMate({ study: { steps, mate }, at, step, board, winner, their, our }: Look): string | undefined {
  if (!mate || at < steps.length - 2) return undefined;
  if (!mate.isShown) return `${NAME[winner]} can force checkmate in ${mate.moves === 1 ? 'one move' : `${mate.moves} moves`}.`;
  const smothered = isSmothered(step) ? `. ${capital(their)} king has no room, because its own pieces stand all around it` : '';
  return step.move.san.endsWith('#') ? `${our} ${pieceOn(board, step.to)} gives checkmate${smothered}.` : undefined;
}

const kingOf = (board: Board, color: Color): number => squaresOf(board, color, 'k')[0] ?? 0;

function isSmothered({ after, piece, color }: Step): boolean {
  const king = kingOf(after, other(color));
  return piece.kind === 'n' && reach(after, king).every((square) => after[square]?.color === other(color));
}

function backRank({ step, board, loser, their }: Look): string | undefined {
  if (!step.move.san.endsWith('#')) return undefined;
  const king = kingOf(board, loser);
  const home = loser === 'white' ? 0 : 7;
  const isAlongTheRow = checkers(board, loser).some((from) => rankOf(from) === home && 'rq'.includes(board[from]?.kind ?? ''));
  if (rankOf(king) !== home || !isAlongTheRow) return undefined;
  const inFront = reach(board, king).filter((square) => rankOf(square) !== home);
  const blocked = inFront.filter((square) => board[square]?.color === loser);
  if (blocked.length < inFront.length - 1) return undefined;
  const pieces = blocked.length === 1 ? 'own piece stands' : 'own pieces stand';
  return `${their} king on ${nameOf(king)} cannot leave its back row, because its ${pieces} in the way. That is a back-rank mate.`;
}

// ---------------------------------------------------------------- several attacks at once

function doubleCheck({ step, board, loser, their }: Look): string | undefined {
  const from = checkers(board, loser);
  if (from.length < 2) return undefined;
  return `${step.move.san} is a double check: ${list(from.map((square) => `the ${pieceOn(board, square)}`))} attack ${their} king at the same time, so only a king move helps.`;
}

function fork(look: Look): string | undefined {
  const { study, step, board, loser, their, our } = look;
  const targets = reach(board, step.to).filter((square) => board[square]?.color === loser && isWorthTaking(board, step.to, square));
  const pieces = targets.filter((square) => board[square]?.kind !== 'p');
  const isNew = targets.some((square) => !reach(step.before, step.from).includes(square));
  if (targets.length < 2 || pieces.length === 0 || !isNew) return undefined;
  const isUsed = targets.some((square) => takenLater(look, square, step.to));
  const isStillOpen = study.open && pieces.length > 1 && bestExchange(board, step.to, loser) === 0;
  if (!isUsed && !isStillOpen) return undefined;
  const strongest = (pieces.length > 1 ? pieces : targets).sort((a, b) => valueAt(board, b) - valueAt(board, a));
  return `${our} ${pieceOn(board, step.to)} attacks ${piecesOf(their, board, strongest)} at the same time. That is a fork.`;
}

function skewer(look: Look): string | undefined {
  const { step: { to }, board, loser, their, our } = look;
  if (!'brq'.includes(board[to]?.kind ?? '')) return undefined;
  const seen = reach(board, to);
  for (const front of seen.filter((square) => board[square]?.color === loser && isWorthTaking(board, to, square))) {
    const behind = reach(without(board, front), to).find((square) => !seen.includes(square) && board[square]?.color === loser);
    if (behind === undefined || board[behind]?.kind === 'p' || valueAt(board, front) < valueAt(board, behind) || !takenLater(look, behind, to)) continue;
    return `${our} ${pieceOn(board, to)} attacks ${their} ${pieceOn(board, front)}. When the ${PIECE[board[front]?.kind ?? 'k']} moves away, the ${pieceOn(board, behind)} behind it is lost. That is a skewer.`;
  }
  return undefined;
}

/** Lines of other pieces that open because this one moves away */
function opened({ before, after, color, from, to }: Step): { slider: number; target: number }[] {
  return squaresOf(after, color)
    .filter((square) => square !== to && 'brq'.includes(after[square]?.kind ?? '') && reach(before, square).includes(from))
    .flatMap((slider) => reach(after, slider)
      .filter((target) => after[target]?.color === other(color) && !reach(before, slider).includes(target))
      .map((target) => ({ slider, target })));
}

const sayOpened = ({ step, board, their, our }: Look, slider: number, target: number): string =>
  `${our} ${PIECE[step.piece.kind]} moves from ${nameOf(step.from)} and opens the line from the ${pieceOn(board, slider)} to ${their} ${pieceOn(board, target)}. That is a discovered attack.`;

function discoveredCheck(look: Look): string | undefined {
  const line = opened(look.step).find(({ target }) => look.board[target]?.kind === 'k');
  return line && sayOpened(look, line.slider, line.target);
}

function discoveredAttack(look: Look): string | undefined {
  const { study, at, step, board } = look;
  const next = study.steps[at + 2];
  const line = opened(step).find(({ slider, target }) => {
    if (board[target]?.kind === 'k') return !!step.captured || (next?.from === step.to && !!next.captured);
    return board[target]?.kind !== 'p' && isWorthTaking(board, slider, target) && takenLater(look, target, slider);
  });
  return line && sayOpened(look, line.slider, line.target);
}

// ---------------------------------------------------------------- pieces that cannot do their job

export interface Pin { pinner: number; behind: number }

/** The attacker that would hit something bigger if the piece on this square moved away */
export function pinOn(board: Board, square: number): Pin | undefined {
  const piece = board[square];
  if (!piece || piece.kind === 'k') return undefined;
  const open = without(board, square);
  for (const pinner of attackers(board, square, other(piece.color))) {
    if (!'brq'.includes(board[pinner]?.kind ?? '')) continue;
    const seen = reach(board, pinner);
    const behind = reach(open, pinner).find((target) => !seen.includes(target) && board[target]?.color === piece.color);
    if (behind === undefined || valueAt(board, behind) <= valueAt(board, square)) continue;
    if (board[behind]?.kind === 'k' || captureGain(open, pinner, behind) > 0) return { pinner, behind };
  }
  return undefined;
}

/** Either a pinned piece cannot take back, or it cannot run away. */
function pin(look: Look): string | undefined {
  return look.step.captured ? cannotTakeBack(look) ?? cannotRun(look) : undefined;
}

function cannotTakeBack({ step: { to }, board, winner, loser, their, our }: Look): string | undefined {
  if (bestExchange(board, to, loser) > 0 || checkers(board, loser).some((square) => square !== to)) return undefined;
  const stuck = attackers(board, to, loser).find((from) => board[from]?.kind !== 'k' && !isAllowed(board, from, to)
    && valueAt(board, to) > bestExchange(play(board, from, to), to, winner));
  const line = stuck === undefined ? undefined : pinOn(board, stuck);
  if (stuck === undefined || !line) return undefined;
  return `${their} ${pieceOn(board, stuck)} cannot take back on ${nameOf(to)}. It is pinned to the ${pieceOn(board, line.behind)} by ${our} ${pieceOn(board, line.pinner)}.`;
}

function cannotRun({ study, at, step, winner, loser, their, our }: Look): string | undefined {
  const answer = study.steps[at - 1];
  if (!answer || answer.to === step.to) return undefined;
  const { before } = answer;
  const line = pinOn(before, step.to);
  if (!line || before[step.to]?.kind === 'p' || checkers(before, loser).length > 0 || bestExchange(before, step.to, winner) <= 0) return undefined;
  const couldRun = reach(before, step.to).some((to) => before[to]?.color !== loser && bestExchange(play(before, step.to, to), to, winner) <= 0);
  if (!couldRun) return undefined;
  const behind = before[line.behind]?.kind ?? 'q';
  const why = behind === 'k' ? 'so it may not move away' : `so if it moves away, the ${PIECE[behind]} is lost`;
  return `${their} ${pieceOn(before, step.to)} is pinned to the ${pieceOn(before, line.behind)} by ${our} ${pieceOn(before, line.pinner)}, ${why}.`;
}

function removesDefender(look: Look): string | undefined {
  const { study, at, step, winner, loser, their } = look;
  const later = study.steps[at + 2];
  if (!step.captured || !later || later.to === step.to) return undefined;
  const { before, to: gone } = step;
  const target = later.to;
  if (!reach(before, gone).includes(target)) return undefined;
  const wins = !!later.captured && before[target]?.color === loser && takenLater(look, target) === later && captureGain(before, step.from, gone) <= 0
    && bestExchange(before, target, winner) <= 0 && bestExchange(without(before, gone), target, winner) > 0;
  if (!wins && !later.move.san.endsWith('#')) return undefined;
  const guarded = before[target]?.color === loser ? `the ${pieceOn(before, target)}` : `the square ${nameOf(target)}`;
  return `${their} ${pieceOn(before, gone)} protects ${guarded}. When it is gone, ${later.move.san} is possible.`;
}

function trappedPiece(look: Look): string | undefined {
  const { study, step: { before }, board, winner, loser, their } = look;
  if (checkers(board, loser).length > 0) return undefined;
  const trapped = squaresOf(board, loser).find((square) =>
    'nbrq'.includes(board[square]?.kind ?? '')
    && bestExchange(board, square, winner) > 0 && bestExchange(before, square, winner) <= 0
    && (study.open || takenLater(look, square))
    && !pinOn(board, square)
    && movesFrom(board, square).every((to) => isLostOn(board, square, to, winner)));
  return trapped === undefined ? undefined : `${their} ${pieceOn(board, trapped)} is attacked and has no safe square to go to. It is trapped.`;
}

function isLostOn(board: Board, from: number, to: number, winner: Color): boolean {
  const won = board[to] ? valueAt(board, to) : 0;
  return bestExchange(play(board, from, to), to, winner) > won;
}

// ---------------------------------------------------------------- simple gains

function hangingPiece({ at, step: { before, from, to, captured }, me, their }: Look): string | undefined {
  if (!captured || at > 1 || !before[to] || captureGain(before, from, to) <= 0) return undefined;
  return `${their} ${pieceOn(before, to)} ${whyInDanger(before, to, me)}.`;
}

function promotion({ study, step, winner, our }: Look): string | undefined {
  const { promotion: kind } = step;
  if (!kind || !study.trade?.promoted[winner].includes(kind)) return undefined;
  return `${our} pawn reaches ${nameOf(step.to)} and becomes a ${PIECE[kind]}.`;
}

function winsMaterial({ study: { trade } }: Look): string | undefined {
  return trade && describeTrade(trade);
}

function firstCheck({ at, step: { move }, loser, me }: Look): string | undefined {
  if (at > 1 || !move.san.endsWith('+')) return undefined;
  return `${move.san} is check, so ${loser === me ? 'you have' : `${NAME[loser]} has`} to answer it at once.`;
}
