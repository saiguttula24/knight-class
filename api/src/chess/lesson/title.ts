import { NAME } from '../words';
import { from, mover, pick, to, trappedPiece, victimOn } from './phrases';
import type { Topic, View } from './topic';

const LONGEST_TITLE = 60;

export function titleOf(topic: Topic, view: View, index: number): string {
  const enemy = NAME[view.enemy];
  const { move, answer } = view;
  const titles: Record<Topic, () => string[]> = {
    'stalemate': () => ['Stalemate: no legal move is left'],
    'ignored-mate': () => [`${enemy} was threatening checkmate`],
    'back-rank': () => ['The king is locked in on its back row'],
    'allowed-mate': () => ['This move lets the king be caught', 'The king is in more danger than it looks'],
    'trapped-piece': () => [`The ${trappedPiece(view.played.ideas)} has no safe square`],
    'ignored-danger': () => [`The ${victimOn(answer)} needed help`, `The ${victimOn(answer)} was in danger already`, `The ${victimOn(answer)} is still in danger`],
    'unsafe-square': () => [`The ${mover(move)} is not safe on ${to(move)}`, `The ${mover(move)} goes to a dangerous square`, `${enemy} is waiting on ${to(move)}`],
    'bad-trade': () => [`The ${victimOn(move)} costs too much`, 'A capture that does not pay', `The ${victimOn(move)} was protected`],
    'left-post': () => [`The ${mover(move)} had a job on ${from(move)}`],
    'opened-line': () => [`The ${mover(move)} opens a line for ${enemy}`],
    'fork': () => [`${enemy} attacks two pieces at once`, 'One move, two attacks'],
    'skewer': () => ['Two pieces on one line'],
    'discovered-attack': () => ['An attack from behind'],
    'pin': () => ['A pinned piece cannot help'],
    'removes-defender': () => ['The protector disappears'],
    'promotion': () => [`${enemy}'s pawn gets through`],
    'lost-material': () => [`This move costs ${view.played.result?.won ?? 'too much'}`, `The square to watch was ${to(answer)}`, `${enemy} has a strong answer`],
    'doubtful-gain': () => ['Taking pieces is not everything'],
    'missed-mate': () => ['There was a checkmate'],
    'missed-win': () => winTitles(view),
    'no-take-back': () => ['The moment to take back', 'First take back, then go on', 'Something is missing now'],
    'position': () => positionTitles(view),
  };
  const title = pick(titles[topic](), index);
  return title.length <= LONGEST_TITLE ? title : 'This move costs too much';
}

function winTitles({ better: { result }, enemy }: View): string[] {
  if (!result?.won || result.newQueen) return [`A chance to get a new ${result?.newQueen || 'queen'}`];
  return [`A chance to win ${result.won}`, `${NAME[enemy]} left ${result.won} behind`, 'There was something to win'];
}

/** As loud as the loss: an inaccuracy gets a quiet title */
function positionTitles({ facts: { mark, chanceBefore: before, chanceAfter: after }, enemy }: View): string[] {
  const name = NAME[enemy];
  if (mark === '?!') return ['A small step back', 'There was a better move', 'A little less than possible'];
  if (before >= 57 && after >= 57) return ['Part of the advantage is gone', 'The advantage gets smaller', 'There was a stronger move'];
  if (before >= 57) return ['The advantage is gone', `${name} is back in the game`, 'The better position slips away'];
  if (before < 43) return ['A difficult position gets harder', `${name} gets even more`, 'Hard to defend, and now harder'];
  if (after >= 43) return ['Some of your chances are gone', 'There was a stronger move', 'A quiet move with a price'];
  return [`${name} gets the better game`, after < 30 ? `${name} takes over` : `The balance tips to ${name}`, 'A quiet move with a price'];
}
