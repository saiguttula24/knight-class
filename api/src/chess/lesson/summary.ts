import type { Color, MomentFacts } from '../../contract';
import { wasStanding } from './phrases';
import { HABIT, IN_COMMON, PRACTICE } from './rules';
import { topicOf, viewOf } from './topic';
import { NAME, capital, list, number } from '../words';

/** Two or three sentences to the pupil about the whole game, and one thing to practice */
export function summarizeWithoutAi(moments: MomentFacts[], side: Color): { summary: string; practice: string } {
  const [worst] = [...moments].sort((a, b) => loss(b) - loss(a));
  const [first] = moments;
  if (!first || !worst) {
    return {
      summary: `The engine found no big mistake by ${NAME[side]} in this game.`,
      practice: 'Look at the mistakes of the other side. Did you use all of them?',
    };
  }
  const habits = moments.map(habitOf);
  const common = habits.find((habit, index) => habits.indexOf(habit) !== index);
  const habit = common ?? habitOf(worst);
  const count = habits.filter((one) => one === habit).length;
  return {
    summary: [
      `${capital(number(moments.length))} ${nameMoves(moments)} cost you the most: ${list(moments.map(placed))}.`,
      common ? `In ${count === moments.length ? (count === 2 ? 'both' : 'all') : number(count)} of them ${IN_COMMON[habit]}.` : explainWorst(worst, moments.length),
      first.chanceBefore >= 43 ? `Before move ${numberOf(first)} ${wasStanding(first.chanceBefore, first.move.color)}.` : '',
    ].filter(Boolean).join(' '),
    practice: PRACTICE[habit],
  };
}

const loss = (moment: MomentFacts): number => moment.chanceBefore - moment.chanceAfter;
const habitOf = (moment: MomentFacts) => HABIT[topicOf(viewOf(moment))];
const numberOf = ({ ply }: MomentFacts): number => Math.ceil(ply / 2);
const placed = (moment: MomentFacts): string => `${moment.move.san} on move ${numberOf(moment)}`;

function nameMoves(moments: MomentFacts[]): string {
  const name = moments.every(({ mark }) => mark === '?!') ? 'small slip' : 'move';
  return moments.length === 1 ? name : `${name}s`;
}

const explainWorst = (worst: MomentFacts, count: number): string =>
  `${count === 1 ? '' : `The most expensive one was ${worst.move.san}. `}On that move ${IN_COMMON[habitOf(worst)]}.`;
