import type { Color, MomentFacts } from '../../contract';
import { standing, wasStanding } from './phrases';
import { HABIT, IN_COMMON, PRACTICE } from './rules';
import { topicOf, viewOf } from './topic';
import { NAME, capital, list, number } from '../words';

/** Two or three sentences to the pupil about these moments, and one thing to practice */
export function summarizeWithoutAi(moments: MomentFacts[], side: Color): { summary: string; practice: string } {
  const [worst, next] = [...moments].sort((a, b) => loss(b) - loss(a));
  if (!worst) {
    return {
      summary: `The engine found no big mistake by ${NAME[side]} in this game.`,
      practice: 'Look at the mistakes of the other side. Did you use all of them?',
    };
  }
  if (!next) return { summary: summarizeOne(worst), practice: PRACTICE[habitOf(worst)] };

  const habits = moments.map(habitOf);
  const common = habits.find((habit, index) => habits.indexOf(habit) !== index);
  const count = habits.filter((one) => one === common).length;
  return {
    summary: [
      `${capital(number(moments.length))} ${nameMoves(moments)} cost you the most: ${list(moments.map(placed))}.`,
      common ? `In ${count === moments.length ? (count === 2 ? 'both' : 'all') : number(count)} of them ${IN_COMMON[common]}.` : explainWorst(worst),
      sayStart(moments[0]),
    ].filter(Boolean).join(' '),
    practice: PRACTICE[common ?? habitOf(worst)],
  };
}

/** The game can have more mistakes than this one, so nothing here is about the whole game. */
function summarizeOne(moment: MomentFacts): string {
  const { mark, chanceBefore, chanceAfter, move: { color } } = moment;
  const isTurn = standing(chanceBefore, color) !== standing(chanceAfter, color);
  return [
    `One ${mark === '?!' ? 'small slip' : 'move'} stands out: ${placed(moment)}.`,
    isTurn ? `Before it ${wasStanding(chanceBefore, color)}, and after it ${standing(chanceAfter, color)}.` : '',
    `${capital(IN_COMMON[habitOf(moment)])}.`,
  ].filter(Boolean).join(' ');
}

const loss = (moment: MomentFacts): number => moment.chanceBefore - moment.chanceAfter;
const habitOf = (moment: MomentFacts) => HABIT[topicOf(viewOf(moment))];
const numberOf = ({ ply }: MomentFacts): number => Math.ceil(ply / 2);
const placed = (moment: MomentFacts): string => `${moment.move.san} on move ${numberOf(moment)}`;
const nameMoves = (moments: MomentFacts[]): string => (moments.every(({ mark }) => mark === '?!') ? 'small slips' : 'moves');

const explainWorst = (worst: MomentFacts): string =>
  `The most expensive one was ${worst.move.san}. On that move ${IN_COMMON[habitOf(worst)]}.`;

const sayStart = (first?: MomentFacts): string =>
  (first && first.chanceBefore >= 43 ? `Before move ${numberOf(first)} ${wasStanding(first.chanceBefore, first.move.color)}.` : '');
