import { boardOf, nameOf } from '../../../../../api/src/chess/board';
import type { Step } from '../../../../../api/src/chess/study';
import type { Compare, Pattern } from '../contract';
import { aimOf, isPossible, isSameAim, type Aim } from './aim';
import { A_PIECE, likingOf, looseOf, stepOf, survey, type Option } from './options';
import { findProspects } from './prospects';
import { findWays, hopeAfter, mayOffer, type Candidate, type Way } from './search';
import { findChance, seePattern, type Seen } from './sight';

/** Milliseconds for one move. With 1700 the opponent finds a chance in one game out of twelve less. */
const PATIENCE = 2400;
const SURVEY = { depth: 6, time: 400 };
/** So little sees a person at first sight. */
const FIRST_SIGHT = { depth: 2, time: 100, isFresh: true };

/**
 * A plan becomes visible only over some moves. So the first and the second move wait with a chance that is there already,
 * but only if the next move has at least this hope: a chance that was let go comes back in only two games out of three.
 */
const GOOD_HOPE = [0.7, 0.85];
const MOST_OFFERS = 10;
/**
 * What an offer may cost, in hundredths of a pawn: a rook and a little more, because that is what the best known fork
 * wins. From this turn on it may be more, because a chance that never comes teaches nothing.
 */
const MOST_COST = { early: 700, late: 850, from: 6 };
/** The short look is often wrong by this much, in hundredths of a pawn. The careful one decides. */
const BLUR = 150;

/** In hundredths of a pawn: whoever leaves so much on the board does it on purpose. */
const MERCY = 150;
/** The game is level as long as the pupil is not further behind than this, and not further ahead. */
const LEVEL = { least: -100, most: 250 };
/** Moves after which the pupil is further ahead are not even considered, unless that cannot be helped. */
const TOO_FAR = { ahead: 400, further: 120 };

/** What the plan is worth compared with a good normal move, in hundredths of a pawn */
const WORTH = { chance: 400, samePlan: 60, tension: 30 };

export interface Decision {
  step: Step;
  isOffer: boolean;
  aim?: Aim;
  /** The chance, if this move offers one */
  seen?: Seen;
  /** How probable it is that a chance comes within the next three moves, 0 to 1 */
  hope: number;
  looked: number;
  /** A capture that would have won the game, and that the opponent did not make to keep it level */
  spared?: Step;
}

interface Question {
  compare: Compare;
  fen: string;
  pattern: Pattern;
  /** 1 for the first move of the opponent */
  turn: number;
  aim?: Aim;
  random: () => number;
  signal?: AbortSignal;
}

export async function think(question: Question): Promise<Decision> {
  const { compare, fen, pattern, turn, aim: old, signal } = question;
  const end = performance.now() + PATIENCE;
  const firstSight = await survey(compare, fen, { ...FIRST_SIGHT, signal });
  const options = await survey(compare, fen, { ...SURVEY, signal });
  let looked = options.length;

  const { offer, asked } = await findOffer(question, options, firstSight, end);
  looked += asked;
  const goodHope = GOOD_HOPE[turn - 1] ?? Infinity;
  if (offer && goodHope > 1) return { ...offer, looked };

  const candidates = normalMoves(question, options);
  const mostAt = (score: number) => mostCost(turn + 1, score);
  looked += await findWays(candidates, { compare, pattern, turn, mostAt, end, signal });
  const best = candidates.reduce((a, b) => (worthOf(b, old) > worthOf(a, old) ? b : a));
  const { step, ways } = best;
  const next = hopeAfter(best);
  if (offer && next < goodHope) return { ...offer, looked };

  // Whatever the reason for a move was: if it gives a chance, the pupil has one.
  const seen = await findChance(compare, step.move.after, pattern, signal);
  if (seen) return { ...offerWith(step, seen), looked };
  const aim = chooseAim(ways, old, step.move.after);
  const spared = sparedBy(fen, options, step);
  return { step, isOffer: false, aim, hope: hopeOf(next), looked, spared };
}

type Offer = Omit<Decision, 'looked'>;
const offerWith = (step: Step, seen: Seen): Offer => ({
  step,
  isOffer: true,
  seen,
  aim: aimOf(seen),
  hope: 1,
});

/**
 * How probable a chance within the next three moves is. `next` is the probability that the very next move can give it.
 * The numbers fit what has happened in the games of `api/scripts/teach/measure.ts`.
 */
const hopeOf = (next: number): number => Math.min(0.95, 0.2 + 0.8 * next);

/** Whoever is ahead can give more, and has to, or the pupil would still be lost afterwards. */
const mostCost = (turn: number, score: number): number =>
  (turn < MOST_COST.from ? MOST_COST.early : MOST_COST.late) + Math.max(0, -score);

/** A move that gives the chance now, the most natural one first */
async function findOffer(
  { compare, fen, pattern, turn, signal }: Question,
  options: Option[],
  firstSight: Option[],
  end: number,
): Promise<{ offer?: Offer; asked: number }> {
  const best = options[0].score;
  const most = mostCost(turn, best);
  const promising = new Set(
    findProspects(boardOf(fen), pattern).map(({ offer }) => nameOf(offer.from) + nameOf(offer.to)),
  );
  const seems = (uci: string) => firstSight.find((option) => option.uci === uci)?.cost ?? 0;
  const offers = options
    .filter(({ cost }) => cost <= most + BLUR)
    .map((option) => ({ ...option, step: stepOf(fen, option.uci) }))
    .filter(
      ({ uci, step, answer }) =>
        promising.has(uci.slice(0, 4)) ||
        (answer.line.length > 0 && seePattern(step.move.after, answer, pattern)),
    )
    .filter(({ step }) => mayOffer(step, turn))
    .map(({ uci, step, cost }) => ({ step, value: likingOf(step) - (cost + seems(uci)) / 3 }))
    .sort((a, b) => b.value - a.value)
    .slice(0, MOST_OFFERS);
  for (const [index, { step }] of offers.entries()) {
    if (performance.now() > end) return { asked: index };
    const seen = await findChance(compare, step.move.after, pattern, signal);
    if (seen && seen.score - best <= most)
      return { offer: offerWith(step, seen), asked: index + 1 };
  }
  return { asked: offers.length };
}

/**
 * Moves that keep the game level, the most natural one first. Whoever is ahead gives something back, and does not punish
 * every mistake.
 */
function normalMoves({ fen, random }: Question, options: Option[]): Candidate[] {
  const best = options[0].score;
  const { least, most } = LEVEL;
  const wasLevel = best >= least;
  const missedBy = (score: number) =>
    (wasLevel ? score - best : Math.max(0, least - score)) + Math.max(0, score - most);
  const moves = options
    .filter(({ score }) => score <= Math.max(TOO_FAR.ahead, best + TOO_FAR.further))
    .map(({ uci, score }): Candidate => {
      const step = stepOf(fen, uci);
      return {
        step,
        score,
        value: likingOf(step) - missedBy(score) + 15 * random(),
        tension: 0,
        ways: [],
      };
    })
    .sort((a, b) => b.value - a.value);
  const safe = moves.filter(({ step }) => looseOf(step.after) < A_PIECE || step.captured);
  return safe.length > 0 ? safe : moves;
}

function worthOf({ value, tension, ways }: Candidate, old: Aim | undefined): number {
  const same = old ? ways.filter(({ aim }) => isSameAim(aim, old)) : [];
  return (
    value +
    WORTH.chance * promiseOf(ways) +
    WORTH.samePlan * promiseOf(same) +
    WORTH.tension * Math.min(3, tension)
  );
}

/** How probable the chances are. A cheap one counts more, because it looks like a small mistake. */
const promiseOf = (ways: Way[]): number =>
  ways.reduce((sum, { share, cost }) => sum + share * cheapness(cost), 0);
const cheapness = (cost: number): number => Math.min(1, Math.max(0.3, (700 - cost) / 400));

/** The opponent keeps its plan as long as it can work. */
function chooseAim(ways: Way[], old: Aim | undefined, fen: string): Aim | undefined {
  const same = old && ways.find(({ aim }) => isSameAim(aim, old));
  if (same) return same.aim;
  const [best] = [...ways].sort((a, b) => promiseOf([b]) - promiseOf([a]));
  if (best) return best.aim;
  return old && isPossible(old, fen) ? old : undefined;
}

/** Whoever would win the game with a capture and does not make it lets the pupil live. */
function sparedBy(fen: string, options: Option[], { move, to }: Step): Step | undefined {
  const cost = options.find(({ uci }) => uci === move.uci)?.cost ?? 0;
  const best = stepOf(fen, options[0].uci);
  const isWinning = options[0].score < LEVEL.least && cost >= MERCY;
  return isWinning && best.captured && best.to !== to ? best : undefined;
}
