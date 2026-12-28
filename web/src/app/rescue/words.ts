import { other, VALUE } from '../../../../api/src/chess/board';
import { hintOf } from '../../../../api/src/chess/lesson/hint';
import { join, mover, standing, victim, victimOn } from '../../../../api/src/chess/lesson/phrases';
import { whyNotTakeBack } from '../../../../api/src/chess/lesson/take-back';
import {
  gainOf,
  isWinMissed,
  topicOf,
  viewOf,
  type Told,
  type View,
} from '../../../../api/src/chess/lesson/topic';
import { purposes, tellMove } from '../../../../api/src/chess/purpose';
import type { Step } from '../../../../api/src/chess/study';
import { capital, NAME, PIECE } from '../../../../api/src/chess/words';
import type { Color, GameMove, MomentFacts } from '../../../../api/src/contract';
import type { Draw } from './game-board';
import type { Help } from './rescue';

/** A pawn is worth this much at most, in points of the chance to win. A bigger loss must have another reason. */
const PAWN = 18;
/** In pawns. Whoever loses a whole piece needs no other reason. */
const PIECE_LOST = 3;

/**
 * One or two short sentences about a move that was not good enough. They say what the move loses, also if the visitor is
 * still better, and they do not name the better move, because the visitor is looking for it.
 */
export function sayLoss(facts: MomentFacts): string {
  const view = viewOf(facts);
  return (
    sayMate(view) ??
    sayTakeBack(view) ??
    sayTactic(view) ??
    sayMaterial(view) ??
    sayMissed(view) ??
    sayChange(view)
  );
}

function sayMate({ played, enemy, answer }: View): string | undefined {
  if (played.mateBy !== enemy || !answer) return undefined;
  const { san } = answer.move;
  if (san.endsWith('#')) return `${NAME[enemy]} gives checkmate with ${san}.`;
  return `${NAME[enemy]} answers ${san}, and you cannot stop the checkmate any more.`;
}

function sayTakeBack(view: View): string | undefined {
  const { justLost, enemy, facts } = view;
  if (!justLost || topicOf(view) !== 'no-take-back') return undefined;
  return `${NAME[enemy]} has just taken your ${PIECE[justLost.piece]}, and ${facts.move.san} does not take back.`;
}

/** The answer attacks two pieces at once, or one that cannot get away. */
function sayTactic({ played: { ideas } }: View): string | undefined {
  const found = ideas.find(({ idea, at }) => at === 1 && ['fork', 'trapped-piece'].includes(idea));
  return found?.text.replace(/ (That is a fork|It is trapped)\.$/, '');
}

function sayMaterial({ played, me, enemy, answer, facts }: View): string | undefined {
  const { result } = played;
  const isReason = pawnsIn(played) >= PIECE_LOST || explains(played, facts);
  if (!answer || result?.winner !== enemy || !isReason) return undefined;
  const { won, paid, newQueen } = result;
  if (answer.captured && won.startsWith(`a ${victim(answer)}`)) {
    const price = paid ? `, and you get only ${paid} for it` : '';
    const loss = `${NAME[enemy]} takes your ${victimOn(answer)}${price}.`;
    return join([loss, whyNotTakeBack(answer, played.study.steps.slice(2), me)]);
  }
  const loss = newQueen
    ? `${NAME[enemy]} gets a new ${newQueen}`
    : `in the end you lose ${won}${paid ? ` and get only ${paid} for it` : ''}`;
  return `${NAME[enemy]} answers ${answer.move.san}, and ${loss}.`;
}

function sayMissed(view: View): string | undefined {
  const { better, me, facts } = view;
  if (better.mateBy === me) {
    return 'You can force checkmate here, and this move lets the chance go.';
  }
  const { result } = better;
  const isKnown = result && isWinMissed(view) && explains(better, facts);
  if (!isKnown || losesPiece(view)) return undefined;
  const gain = result.newQueen ? `get a new ${result.newQueen}` : `win ${result.won}`;
  return `You can ${gain} here, and this move lets the chance go.`;
}

/** The answer takes a piece, and the visitor does not get enough for it. */
function losesPiece({ played, me, answer }: View): boolean {
  const lost = played.study.steps.reduce((sum, { captured, color }) => {
    return sum + (captured ? VALUE[captured] : 0) * (color === me ? -1 : 1);
  }, 0);
  return !!answer?.captured && answer.captured !== 'p' && lost >= 2;
}

/** If only a pawn is at stake, a big loss comes from something else. */
const explains = (told: Told, { chanceBefore, chanceAfter }: MomentFacts): boolean =>
  chanceBefore - chanceAfter < pawnsIn(told) * PAWN;

/** What one side wins in a line, whichever it is */
const pawnsIn = (told: Told): number => Math.abs(gainOf(told, 'white'));

function sayChange(view: View): string {
  const { facts, played, me, enemy, answer, justLost } = view;
  const change = changeOf(facts, me);
  if (!answer) return `${capital(change)}.`;
  const { captured, move } = answer;
  const reply = `${NAME[enemy]} answers ${move.san}`;
  const attack = !captured && sayAttack(answer, me);
  if (attack) return `${reply}. ${attack}, and ${change}.`;

  const isTakenBack = played.study.steps.slice(2).some((step) => step.to === answer.to);
  const check = move.san.endsWith('+') ? ' with check' : '';
  const takes = `${NAME[enemy]} takes your ${victimOn(answer)}${check}`;
  if (captured) return `${isTakenBack && !losesPiece(view) ? reply : takes}, and ${change}.`;
  const isQuiet = !played.result && !played.study.doubtful && !justLost;
  return isQuiet ? `You lose nothing at once, but ${change}.` : `${reply}, and ${change}.`;
}

/** 'It attacks your bishop on c4' */
const sayAttack = (answer: Step, me: Color): string | undefined =>
  purposes(answer, me)
    .find(({ aim }) => aim === 'attacks')
    ?.text.replace(/\.$/, '');

/** 'You are a little better' would sound like praise, so it names what is gone. */
function changeOf({ chanceBefore, chanceAfter }: MomentFacts, me: Color): string {
  const [was, now] = [standing(chanceBefore, me), standing(chanceAfter, me)];
  if (chanceAfter >= 70) return 'a part of your advantage is gone';
  if (chanceAfter >= 57) return 'now you are only a little better';
  if (was === now) return 'your position gets worse';
  return chanceAfter >= 43 ? 'your advantage is gone' : `now ${now}`;
}

export function sayDraw(draw: Draw, me: Color): string {
  const why: Record<Draw, string> = {
    stalemate: `${NAME[other(me)]} has no legal move left`,
    repetition: 'this position is on the board for the third time',
    'few-pieces': 'nobody has enough pieces left for a checkmate',
    'fifty-moves': 'nobody has taken anything or moved a pawn for fifty moves',
  };
  return `The game is a draw now, because ${why[draw]}.`;
}

export const TOO_HARD = 'Your moves were good, but this game was too hard to save from here.';

/** Every request says a little more: what to look for, the piece, the move. `facts` are about the best move. */
export function sayHelp(level: Help['level'], facts: MomentFacts): Help {
  const view = viewOf(facts);
  if (level === 1) return { level, text: hintOf('position', view, facts.ply) };
  const { best, better, me } = view;
  const { san, uci } = facts.move;
  const square = uci.slice(0, 2);
  if (level === 2) return { level, square, text: `Look at your ${mover(best)} on ${square}.` };
  const [what, why] = best ? tellMove(best, me, better.study.steps[1]) : [];
  const text = join([`Play ${san}.`, what, why]);
  return { level, square, uci, text };
}
