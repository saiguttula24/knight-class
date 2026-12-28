import type { Color, Idea, Line, MomentFacts } from '../../contract';
import { attackers, bestExchange, captureGain, movesFrom, nameOf, other, reach, VALUE, type Board, type Kind } from '../board';
import { mateInOne, piecesInDanger } from '../danger';
import { findIdeas, type Found } from '../ideas';
import { whiteGain } from '../material';
import { studyAgain, type Step, type Study } from '../study';
import { PIECE } from '../words';

/** What a moment is about. */
export type Topic =
  | 'stalemate' | 'ignored-mate' | 'back-rank' | 'allowed-mate'
  | 'trapped-piece' | 'ignored-danger' | 'unsafe-square' | 'bad-trade' | 'left-post' | 'opened-line'
  | 'fork' | 'skewer' | 'discovered-attack' | 'pin' | 'removes-defender' | 'promotion' | 'lost-material' | 'doubtful-gain'
  | 'missed-mate' | 'missed-win' | 'no-take-back' | 'position';

export interface Result { winner: Color; won: string; paid: string; newQueen: string }

/** One line of the facts, studied again to know the squares */
export interface Told {
  study: Study;
  ideas: Found[];
  result?: Result;
  mateBy?: Color;
}

export interface View {
  facts: MomentFacts;
  me: Color;
  enemy: Color;
  board: Board;
  played: Told;
  better: Told;
  /** The move of the game, the answer to it, and the better move */
  move?: Step;
  answer?: Step;
  best?: Step;
  /** What the opponent has just taken, if the pupil can take back */
  justLost?: { piece: Kind; on: string };
}

export function viewOf(facts: MomentFacts): View {
  const me = facts.move.color;
  const played = tell(facts.played, me);
  const better = tell(facts.better, me);
  const [move, answer] = played.study.steps;
  const [, lost, on] = /has just taken your (\w+), and you can take back on (\w\d)/.exec(facts.dangers.join(' ')) ?? [];
  const piece = kindNamed(lost);
  return {
    facts, me, enemy: other(me), played, better, move, answer,
    justLost: piece && on ? { piece, on } : undefined,
    board: move?.before ?? [],
    best: better.study.steps[0],
  };
}

function tell(line: Line, me: Color): Told {
  const result = readResult(line.material);
  const study = studyAgain(line, result?.winner);
  const found = findIdeas(study, me);
  return {
    study, result,
    ideas: line.ideas.map(({ idea, text }) => found.find((one) => one.idea === idea) ?? { idea, text, at: 1 }),
    mateBy: study.mate?.by,
  };
}

function readResult(material = ''): Result | undefined {
  const [, winner, newQueen = '', won = '', paid = ''] = /^(White|Black)(?: gets a new (.+?))?(?: and)?(?: wins (.+?))?(?: for (.+))?\.$/.exec(material) ?? [];
  return winner ? { winner: winner === 'White' ? 'white' : 'black', newQueen, won, paid } : undefined;
}

const kindNamed = (name?: string): Kind | undefined => (Object.keys(PIECE) as Kind[]).find((kind) => PIECE[kind] === name);

const has = (told: Told, idea: Idea): boolean => told.ideas.some((found) => found.idea === idea);

/** What one side wins in a line, in pawns. Negative if it loses something. */
export const gainOf = ({ study: { trade } }: Told, side: Color): number => (trade ? whiteGain(trade) * (side === 'white' ? 1 : -1) : 0);

/** Whether the better move wins more than the move of the pupil. A rook for a knight and a pawn is a trade and no win. */
export function isWinMissed({ better, played, me }: View): boolean {
  const gain = gainOf(better, me);
  const isTrade = gain < 2 && /knight|bishop|rook|queen/.test(better.result?.paid ?? '');
  return !isTrade && gain > Math.max(0, gainOf(played, me));
}

export function topicOf(view: View): Topic {
  const { facts, me, enemy, played, better, justLost, best, move } = view;
  if (/Stalemate/.test(facts.played.moves[0]?.text ?? '')) return 'stalemate';
  if (played.mateBy === enemy) {
    if (view.answer && mateInOne(facts.move.before, enemy)?.san === view.answer.move.san) return 'ignored-mate';
    return has(played, 'back-rank') ? 'back-rank' : 'allowed-mate';
  }
  const loss = isLosing(view) ? lossOf(view) : undefined;
  const couldTakeBack = justLost && best && nameOf(best.to) === justLost.on && move && nameOf(move.to) !== justLost.on && !takesMore(view);
  if (couldTakeBack && better.mateBy !== me) {
    const costOfTheMove = loss === 'unsafe-square' || loss === 'bad-trade' ? bestExchange(move.after, move.to, enemy) : 0;
    if (costOfTheMove <= bestExchange(view.board, best.to, me)) return 'no-take-back';
  }
  if (loss) return loss;
  if (better.mateBy === me) return 'missed-mate';
  if (isWinMissed(view)) return 'missed-win';
  return isGreedy(view) ? 'doubtful-gain' : 'position';
}

/** In the middle of an exchange, the result also counts what was gone before the move. An even trade after that costs nothing. */
function isLosing({ played, enemy, move, answer }: View): boolean {
  const isEvenTrade = move && answer?.to === move.to && gainOf(played, enemy) <= 0;
  return played.study.open === enemy || (played.result?.winner === enemy && !isEvenTrade);
}

/** Taking something bigger is as good as taking back, unless the piece that has just taken goes on. */
const takesMore = ({ move, answer, justLost }: View): boolean =>
  !!move?.captured && !!answer && !!justLost && VALUE[move.captured] > VALUE[justLost.piece] && nameOf(answer.from) !== justLost.on;

/** The pupil wins something with the move, is ahead by the count, and stands worse all the same. */
function isGreedy({ played: { study }, board, move, justLost, me }: View): boolean {
  if (study.doubtful !== me || !move?.captured || captureGain(board, move.from, move.to) <= 0) return false;
  return justLost?.on !== nameOf(move.to) || VALUE[move.captured] > VALUE[justLost.piece];
}

const TACTICS = ['fork', 'skewer', 'discovered-attack', 'pin', 'removes-defender', 'promotion'] as const;
/** The place in the line of the second move after the answer */
const SOON = 3;

/** An idea that comes late in the line is only the reason if the answer threatens it already. */
function isComing({ study: { steps }, ideas }: Told, idea: Idea): boolean {
  const found = ideas.find((one) => one.idea === idea);
  const [, answer] = steps, step = found && steps[found.at];
  if (!answer || !step) return false;
  const isThreatened = movesFrom(answer.after, step.from).includes(step.to) && answer.after[step.to]?.kind === step.captured;
  return found.at <= SOON || isThreatened;
}

/** The first reason that explains the loss, from the simple ones to the tactics */
function lossOf(view: View): Topic {
  const { played, move, answer, enemy, me, board } = view;
  if (!move || !answer) return 'lost-material';
  if (isComing(played, 'trapped-piece')) return 'trapped-piece';
  if (answer.to === move.to) {
    const isTakenForLess = bestExchange(move.after, move.to, enemy) > (move.captured ? VALUE[move.captured] : 0);
    if (isTakenForLess) return move.captured ? 'bad-trade' : 'unsafe-square';
  } else if (isMainLoss(view)) {
    // If the move takes one attacker away and lets another one in, the old danger is not the reason.
    const isNewTaker = opensLine(move, answer);
    if (!isNewTaker && piecesInDanger(board, me).includes(answer.to)) return 'ignored-danger';
    const wasSafe = bestExchange(board, answer.to, enemy) <= 0;
    if (wasSafe && reach(board, move.from).includes(answer.to) && !reach(move.after, move.to).includes(answer.to)) return 'left-post';
    if (isNewTaker) return 'opened-line';
  }
  return TACTICS.find((idea) => isComing(played, idea)) ?? 'lost-material';
}

/** Whether the piece that the answer takes is about what the pupil loses in the end */
function isMainLoss({ answer, played }: View): boolean {
  if (!answer?.captured || !played.result) return false;
  return played.result.won.includes(PIECE[answer.captured]) && (answer.captured !== 'p' || !/knight|bishop|rook|queen/.test(played.result.won));
}

/** Whether the answer uses a line of the opponent that was closed by the piece that moved */
const opensLine = (move: Step, answer: Step): boolean =>
  'brq'.includes(answer.piece.kind) && !attackers(move.before, answer.to, answer.color).includes(answer.from);
