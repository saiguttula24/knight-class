import { reach } from '../board';
import { describeMove } from '../move-words';
import { isPrevented, purposes, tellMove } from '../purpose';
import type { Step } from '../study';
import { NAME, PIECE, list } from '../words';
import { lastOf, mateStory, pick, standing, to, victimOn, type Sentences } from './phrases';
import { biggestCapture } from './problem';
import { whyNotTakeBack } from './take-back';
import type { Result, Topic, View } from './topic';

const FRAMES = ['was better', 'was the move here', 'was stronger'];

/** What the better move does */
export function betterOf(topic: Topic, view: View, index: number): Sentences {
  const { best, better, me, facts } = view;
  if (!best) return ['The engine found nothing better here.'];
  if (best.move.uci === facts.move.uci) return [`The engine looked again and finds nothing better than ${best.move.san}.`];
  const opening = `${best.move.san} ${pick(FRAMES, index)}.`;
  if (better.mateBy === me) return [opening, ...mateWords(view)];
  if (better.result?.winner === me) return [opening, ...winStory(topic, view, best, better.result)];
  return [opening, topic === 'allowed-mate' && mateIsOver(best, view), ...reasonsFor(best, view), outlook(view)];
}

function mateWords({ better, enemy }: View): Sentences {
  const { steps, mate } = better.study;
  if (steps.length === 1) return ['It is checkmate at once.', mateStory(better)];
  return [`After it ${NAME[enemy]} cannot stop the checkmate.`, mate?.isShown && `The line ends with ${lastOf(steps)?.move.san}.`, mateStory(better)];
}

function winStory(topic: Topic, { better, me }: View, best: Step, { newQueen, won, paid }: Result): Sentences {
  const reason = [...better.ideas].filter(({ idea }) => idea !== 'wins-material' && idea !== 'check').sort((a, b) => a.at - b.at)
    .find(({ idea }) => idea !== 'hanging-piece' || topic !== 'missed-win');
  const later = reason && reason.at > 1 ? better.study.steps[reason.at]?.move.san : undefined;
  const gain = [newQueen && `get a new ${newQueen}`, won && `win ${won}`].filter(Boolean).join(' and ');
  return [
    best.captured && reason?.idea !== 'hanging-piece' && best.move.text,
    whyNotTakeBack(best, better.study.steps.slice(1), me),
    !best.captured && !reason && (purposes(best, me)[0]?.text ?? best.move.text),
    later && `Later comes ${later}.`,
    reason ? reason.text : biggestCapture(better, me, 'the'),
    `You ${gain}${paid ? ` for ${paid}` : ''}.`,
  ];
}

function mateIsOver(best: Step, { answer, better }: View): string | undefined {
  if (!answer || better.mateBy || isPrevented(answer, best.move.after)) return undefined;
  // A piece of the pupil on that square is named by the reasons that follow.
  const guards = !best.after[answer.to] && reach(best.after, best.to).includes(answer.to) ? `It protects ${to(answer)}. ` : '';
  // In the new position the same move is written without the sign for checkmate.
  return `${guards}After it, ${describeMove(best.move.after, answer.move.uci).san} does not lead to checkmate.`;
}

/** Why the move is good, at most two reasons, or how the game could go on */
function reasonsFor(best: Step, { better, me, enemy, justLost, answer, move }: View): Sentences {
  const { steps } = better.study;
  if (best.captured && justLost?.on === to(best)) {
    return [`It takes the ${victimOn(best)}, which has just taken your ${PIECE[justLost.piece]}.`];
  }
  // The piece in danger is lost here as well, so the point is what comes after that.
  const [, reply, next] = steps;
  if (next && reply?.captured && answer?.captured && reply.to === answer.to && next.to !== reply.to) {
    const attack = purposes(next, me).find(({ aim }) => aim === 'attacks');
    return [`If ${NAME[enemy]} takes your ${victimOn(reply)} with ${reply.move.san}, you answer ${next.move.san}.`, attack?.text];
  }
  const all = best.captured ? tellMove(best, me, steps[1]) : purposes(best, me, steps[1]).map(({ text }) => text);
  const reasons = all.slice(0, 2);
  if (reasons.length > 0) return reasons;
  if (answer && move && answer.to !== move.to && isPrevented(answer, best.move.after)) return [`After it, ${answer.move.san} is not possible.`];
  return [steps.length > 2 && `A good line goes on with ${list(steps.slice(1, 3).map((step) => step.move.san))}.`];
}

function outlook({ facts, better: { result }, me, enemy, best, justLost }: View): string {
  const { chance } = facts.better;
  if (result?.winner === enemy && result.won) {
    const start = best && justLost?.on === to(best) ? 'In the whole exchange you lose' : 'You still lose';
    const cost = `${start} ${result.won}${result.paid ? ` for ${result.paid}` : ''}, but`;
    return chance >= 43 ? `${cost} ${standing(chance, me)}.` : `${cost} the engine finds nothing better.`;
  }
  if (chance >= 90) return 'You are winning.';
  if (chance >= 57) return `You stay ${chance >= 70 ? 'clearly' : 'a little'} better.`;
  if (chance >= 43) return 'The game stays about equal.';
  if (chance < 10) return `${NAME[enemy]} is winning all the same.`;
  return `${NAME[enemy]} stays ${chance >= 30 ? 'a little' : 'clearly'} better, but you keep more chances than after ${facts.move.san}.`;
}
