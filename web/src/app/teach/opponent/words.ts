import {
  attackers,
  bestExchange,
  isAllowed,
  nameOf,
  play,
  reach,
  squareOf,
  type Board,
  type Kind,
} from '../../../../../api/src/chess/board';
import type { Step } from '../../../../../api/src/chess/study';
import { PIECE, pieces } from '../../../../../api/src/chess/words';
import type { Chance, Thought } from '../contract';
import { isSameAim, missingFor, type Aim } from './aim';
import { reasonOf } from './reason';
import type { Seen } from './sight';

interface Choice {
  step: Step;
  aim?: Aim;
  isOffer: boolean;
  /** A capture that would have won the game */
  spared?: Step;
}

/** Why the opponent made this move. Every sentence follows from the board, or from what the search has found. */
export function explain(
  { step, aim, isOffer, spared }: Choice,
  old: Aim | undefined,
): Pick<Thought, 'kind' | 'text'> {
  const { before, after } = step.move;
  const reason = reasonOf(step)?.text;
  if (isOffer && aim) {
    return {
      kind: 'offer',
      text: reason ? `${reason} But now ${aim.chance}.` : `Now ${aim.chance}.`,
    };
  }
  if (!aim)
    return {
      kind: 'wait',
      text: spared ? mercyFor(spared) : `${reason ?? NORMAL} I see no plan yet.`,
    };

  const isChanged = !!old && !isSameAim(old, aim);
  const first = firstNeed(aim, after);
  if (first) return { kind: isChanged ? 'change' : 'wait', text: `${first} ${aim.wish}` };
  if (isChanged) return { kind: 'change', text: `${lossOf(old, before)} ${aim.wish}` };

  const change = changeOf(step, aim);
  const kind = change ? 'lead' : 'wait';
  if (!old) {
    // A plan that takes two sentences needs no third one.
    const more = aim.pattern === 'fork' ? (change ?? reason) : undefined;
    return { kind, text: more ? `${aim.wish} ${more}` : aim.wish };
  }
  if (change) return { kind, text: `${aim.reminder} ${change}` };
  return { kind, text: spared ? mercyFor(spared) : `${reason ?? NORMAL} ${aim.reminder}` };
}

const NORMAL = 'This is a normal move.';

/** Something that the pupil has to do before the plan can work */
function firstNeed(aim: Aim, fen: string): string | undefined {
  // The piece stands on the square already, and has to come back to it.
  if (aim.next && aim.from === aim.to) return firstOn(aim.piece, aim.next.from);
  const missing = missingFor(aim, fen).find(({ isWhite }) => isWhite);
  return missing && firstOn(missing.kind, missing.square);
}

const firstOn = (kind: Kind, square: string): string =>
  `First I need your ${PIECE[kind]} on ${square}.`;

const mercyFor = ({ captured, to }: Step): string =>
  `I could have taken your ${PIECE[captured ?? 'p']} on ${nameOf(to)}. I let it go, because the game should stay level.`;

/** What a move has changed for the plan, if the board proves it */
const changeOf = (step: Step, aim: Aim): string | undefined =>
  opensTheWay(step, aim) ??
  putsTarget(step, aim) ??
  takesGuardAway(step, aim) ??
  leavesAlone(step, aim);

const mine = ({ piece }: Step): string => `my ${PIECE[piece.kind]}`;

function opensTheWay(step: Step, { way }: Aim): string | undefined {
  const [from, to] = [nameOf(step.from), nameOf(step.to)];
  if (!way.includes(from) || way.includes(to)) return undefined;
  return `So ${mine(step)} leaves ${from} and opens the way.`;
}

function putsTarget(step: Step, { targets, piece }: Aim): string | undefined {
  const to = nameOf(step.to);
  if (!targets.includes(to)) return undefined;
  return `So ${mine(step)} goes to ${to}, where your ${PIECE[piece]} could attack it.`;
}

function takesGuardAway(step: Step, { to }: Aim): string | undefined {
  const had = reach(step.before, step.from).includes(squareOf(to));
  const has = reach(step.after, step.to).includes(squareOf(to));
  return had && !has ? `So ${mine(step)} no longer guards ${to}.` : undefined;
}

function leavesAlone({ before, from }: Step, aim: Aim): string | undefined {
  const target = squareOf(aim.from);
  const taker = attackers(before, target, 'black').find((one) => isAllowed(before, one, target));
  if (taker !== undefined && bestExchange(before, target, 'black') > 0) {
    const kind = before[taker]?.kind ?? 'p';
    return `My ${PIECE[kind]} could take it on ${aim.from}, but I leave it there.`;
  }
  const chaser = before[target]?.kind === 'p' ? undefined : chaserOf(before, target, from);
  return chaser && `I could chase it away with a pawn to ${chaser}, but I leave it there.`;
}

/** The square from which a pawn could attack this piece after one safe step */
function chaserOf(board: Board, target: number, moved: number): string | undefined {
  const isChasing = (from: number, to: number) => {
    const next = play(board, from, to);
    const isSafe = isAllowed(board, from, to) && attackers(next, to, 'white').length === 0;
    return isSafe && reach(next, to).includes(target);
  };
  for (let from = 8; from < 56; from++) {
    const isPawn = board[from]?.kind === 'p' && board[from]?.color === 'black';
    if (!isPawn || from === moved || board[from - 8]) continue;
    const steps = from >= 48 && !board[from - 16] ? [from - 8, from - 16] : [from - 8];
    const to = steps.find((one) => isChasing(from, one));
    if (to !== undefined) return nameOf(to);
  }
  return undefined;
}

/** Why there is a new plan */
function lossOf(old: Aim, fen: string): string {
  const [missing] = missingFor(old, fen);
  if (!missing) return 'I have found a better plan.';
  const whose = missing.isWhite ? 'Your' : 'My';
  return `${whose} ${PIECE[missing.kind]} is not on ${missing.square}, so my plan is gone.`;
}

export function chanceFrom(fen: string, seen: Seen): Chance {
  const { pattern, uci, study, text, links } = seen;
  const prize = prizeOf(seen);
  const { san } = study.steps[0].move;
  return { pattern, fen, uci, san, links, text, ...(prize && { prize }), hints: hintsFor(seen) };
}

function prizeOf({ study: { trade, mate } }: Seen): string | undefined {
  if (mate) return 'It leads to checkmate.';
  if (!trade || trade.white.length === 0) return undefined;
  const price = trade.black.length > 0 ? ` for ${pieces(trade.black)}` : '';
  return `It wins ${pieces(trade.white)}${price}.`;
}

/** The first one helps to look for the right thing, the second one to look at the right piece. */
function hintsFor({ pattern, study, links }: Seen): [string, string] {
  const { piece, from, after } = study.steps[0];
  const look = `Look at your ${PIECE[piece.kind]} on ${nameOf(from)}.`;
  if (pattern === 'fork') {
    return [
      'One of your moves attacks two things at the same time.',
      `${look} Which squares can it reach?`,
    ];
  }
  if (pattern === 'pin') {
    return [
      'One of my pieces seems to protect something. But it cannot move, because my king stands behind it.',
      `${look} What can it take?`,
    ];
  }
  const slider = PIECE[after[squareOf(links[0][0])]?.kind ?? 'q'];
  return [
    'One of your pieces stands in the way of another one.',
    `${look} What does your ${slider} see when it moves away?`,
  ];
}
