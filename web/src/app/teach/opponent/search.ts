import { Chess } from 'chess.js';
import { boardOf, checkers, nameOf, type Board } from '../../../../../api/src/chess/board';
import { purposes } from '../../../../../api/src/chess/purpose';
import { toStep, type Step } from '../../../../../api/src/chess/study';
import type { Compare, Pattern } from '../contract';
import { chanceIn } from '../reader/chance';
import { aimOf, type Aim } from './aim';
import { A_PIECE, hasPurpose, likingOf, looseOf, stepOf } from './options';
import { findProspects, tensionOf, type Prospect } from './prospects';
import { pointsOf, seePattern, type Sight } from './sight';

/** What the pupil will probably answer. A shallow look predicts people better than a deep one, and it takes no time. */
const ANSWERS = { lines: 12, depth: 2, time: 60 };
/** Whether a move that seems to give a chance really does */
const CHECK = { lines: 2, depth: 7, time: 80 };

/** In hundredths of a pawn: a move that is better by this is played e times as often. */
const DOUBT = 70;
/** A move that takes, attacks, develops or protects nothing is played so much less often. */
const IDLE = 0.35;
/** Answers that are less probable do not count. */
const RARE = 0.05;
/** So probable is it that a plan for two moves is not disturbed by the answer in between. */
const UNDISTURBED = 0.35;
/** In hundredths of a pawn: nobody would play a move that looks worse than this. */
const ODD = -40;
/** From this turn on, a move may also look strange, because a chance that never comes teaches nothing. */
const GENEROUS = 5;

/** How often the engine confirms what seems to be a chance, by what the pupil seems to win */
const TRUST: Record<Pattern, number[]> = {
  fork: [0, 0.15, 0.2, 0.25, 0.15, 0.15, 0.15],
  pin: [0, 0.17, 0.1, 0.1, 0.05, 0.05, 0.02],
  'discovered-attack': [0, 0.15, 0.15, 0.1, 0.1, 0.1, 0.05],
};

/** A normal move that the opponent could make now */
export interface Candidate {
  step: Step;
  /** What the engine thinks of it, for the pupil and in hundredths of a pawn */
  score: number;
  /** How much the opponent likes it without the plan, in hundredths of a pawn */
  value: number;
  /** How much of the pattern would be on the board after it */
  tension: number;
  ways: Way[];
}

/** A chance that could come after this move, a probable answer and one or two more moves */
export interface Way {
  answer: Step;
  /** How probable the answer is, less if the plan needs two more moves */
  share: number;
  /** What the opponent gives away for it, in hundredths of a pawn */
  cost: number;
  aim: Aim;
  isNext: boolean;
}

/** How probable it is that the very next move can give the chance, 0 to 1 */
export const hopeAfter = ({ ways }: Candidate): number =>
  ways.reduce((sum, { share, isNext }) => sum + (isNext ? share : 0), 0);

/** Something that looks like a way and still has to be checked */
interface Idea extends Omit<Way, 'aim' | 'cost'> {
  candidate: Candidate;
  /** The score after the answer, in hundredths of a pawn */
  score: number;
  offer: Step;
  /** The same trick after another move or answer has the same name. */
  name: string;
  weight: number;
}

interface Reply {
  candidate: Candidate;
  answer: Step;
  share: number;
  score: number;
}

interface SearchOptions {
  compare: Compare;
  pattern: Pattern;
  turn: number;
  /** What an offer may cost at this score, in hundredths of a pawn */
  mostAt: (score: number) => number;
  /** The time when the search has to stop */
  end: number;
  signal?: AbortSignal;
}

/** Finds out after which moves a chance could come. Returns how many positions it has looked at. */
export async function findWays(candidates: Candidate[], options: SearchOptions): Promise<number> {
  const half = halfOf(options.end);
  const replies: Reply[] = [];
  const ideas: Idea[] = [];
  for (const candidate of candidates) {
    if (performance.now() > half) break;
    const found = await answersTo(candidate, options);
    replies.push(...found);
    ideas.push(...found.flatMap((reply) => ideasFor(reply, options)));
  }
  let looked = replies.length + (await follow(ideas, options));
  if (candidates.some(({ ways }) => ways.length > 0)) return looked;
  const further = await lookFurther(replies, options);
  looked += further.length;
  return looked + (await follow(further, options));
}

/** Half of the time is for finding ideas, the other half for checking them. */
const halfOf = (end: number): number => (performance.now() + end) / 2;
/** Lets the page draw something between two long calculations */
const breathe = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

async function answersTo(
  candidate: Candidate,
  { compare, pattern, signal }: SearchOptions,
): Promise<Reply[]> {
  const { after } = candidate.step.move;
  const seen = (await compare(after, { ...ANSWERS, signal })).filter(({ line }) => line.length > 0);
  const answers = seen.map(({ line, score }) => {
    const answer = stepOf(after, line[0]);
    const loss = pointsOf(seen[0].score) - pointsOf(score);
    return { answer, loss, weight: Math.exp(-loss / DOUBT) * (isIdle(answer) ? IDLE : 1) };
  });
  const total = answers.reduce((sum, { weight }) => sum + weight, 0);
  const replies = answers
    .map(({ answer, loss, weight }): Reply => ({
      candidate,
      answer,
      share: weight / total,
      score: candidate.score - loss,
    }))
    .filter(({ answer, share }) => share >= RARE && !answer.move.san.endsWith('#'));
  for (const { answer, share } of replies)
    candidate.tension += share * tensionOf(answer.after, pattern);
  return replies;
}

const isIdle = (answer: Step): boolean =>
  !answer.captured && !answer.move.san.endsWith('+') && purposes(answer, 'white').length === 0;

/** Moves of the opponent that could give the chance right after this answer */
function ideasFor(reply: Reply, { pattern, turn }: SearchOptions): Idea[] {
  return ideasIn(reply.answer.move.after, pattern, turn + 1).map((idea) => ({
    ...reply,
    ...idea,
    isNext: true,
    weight: idea.weight * reply.share * likingFactor(reply.candidate.value),
  }));
}

/** If nothing works at once: one more normal move, and then the chance. Nobody knows the answer in between, so it is left out. */
async function lookFurther(
  replies: Reply[],
  { pattern, turn, end, signal }: SearchOptions,
): Promise<Idea[]> {
  const half = halfOf(end);
  const ideas: Idea[] = [];
  const likely = [...replies].sort((a, b) => weightOf(b) - weightOf(a));
  for (const reply of likely) {
    if (performance.now() > half) break;
    await breathe();
    signal?.throwIfAborted();
    for (const next of normalMoves(reply.answer.move.after)) {
      if (checkers(next.after, 'white').length > 0) continue;
      for (const idea of ideasIn(passed(next.move.after), pattern, turn + 2)) {
        const share = reply.share * UNDISTURBED;
        ideas.push({
          ...reply,
          ...idea,
          share,
          isNext: false,
          weight: idea.weight * share * likingFactor(likingOf(next)),
        });
      }
    }
  }
  return ideas;
}

const weightOf = ({ share, candidate }: Reply): number => share * likingFactor(candidate.value);
const likingFactor = (liking: number): number => Math.min(1.6, Math.max(0.3, 1 + liking / 150));

function ideasIn(
  fen: string,
  pattern: Pattern,
  turn: number,
): Pick<Idea, 'offer' | 'name' | 'weight'>[] {
  const board = boardOf(fen);
  return findProspects(board, pattern).flatMap((prospect) => {
    const offer = stepOf(fen, uciOf(prospect, board));
    const liking = likingOf(offer);
    if (!mayOffer(offer, turn)) return [];
    const { from, to } = prospect.use;
    const trust = TRUST[pattern][Math.min(6, Math.round(prospect.gain))];
    return [
      { offer, name: `${offer.move.uci} ${from} ${to}`, weight: trust * likingFactor(liking) },
    ];
  });
}

/** Whether the move could give the chance without looking like nonsense */
export const mayOffer = (step: Step, turn: number): boolean =>
  looseOf(step.after) < A_PIECE &&
  (turn >= GENEROUS || (hasPurpose(step) && likingOf(step) >= ODD));

const uciOf = ({ offer: { from, to } }: Prospect, board: Board): string =>
  nameOf(from) + nameOf(to) + (board[from]?.kind === 'p' && to < 8 ? 'q' : '');

/** Moves that could prepare the chance. The queen may go out as well, although nobody likes that in the opening. */
const PREPARATION = { most: 12, liking: -30 };

function normalMoves(fen: string): Step[] {
  const chess = new Chess(fen);
  return chess
    .moves({ verbose: true })
    .map(({ san, lan, before, after }) =>
      toStep({ san, uci: lan, color: 'black', text: '', before, after }),
    )
    .filter((step) => looseOf(step.after) < A_PIECE && hasPurpose(step))
    .map((step) => ({ step, liking: likingOf(step) }))
    .filter(({ liking }) => liking >= PREPARATION.liking)
    .sort((a, b) => b.liking - a.liking)
    .slice(0, PREPARATION.most)
    .map(({ step }) => step);
}

/** The same position, and the opponent is to move again */
function passed(fen: string): string {
  const [pieces, , castling, , , number] = fen.split(' ');
  return `${pieces} b ${castling} - 0 ${number}`;
}

/** Asks the engine about the most promising ideas until the time is over. Returns how many it asked about. */
async function follow(
  ideas: Idea[],
  { compare, pattern, mostAt, end, signal }: SearchOptions,
): Promise<number> {
  const trust = new Map<string, number>();
  const open = new Set(ideas);
  // Whoever has found something looks closer at the same trick and at the same move.
  const worth = ({ weight, name, candidate }: Idea) =>
    weight * (trust.get(name) ?? 1) * (1 + 3 * hopeAfter(candidate));
  let asked = 0;
  while (open.size > 0 && performance.now() < end) {
    const idea = [...open].reduce((a, b) => (worth(b) > worth(a) ? b : a));
    open.delete(idea);
    const { candidate, answer, share, offer, score, name, isNext } = idea;
    if (candidate.ways.some((way) => way.answer === answer)) continue;
    asked++;
    const found = await check(compare, offer.move.after, pattern, signal);
    const cost = found ? found.score - score : Infinity;
    const works = found && cost <= mostAt(score);
    trust.set(name, works ? 6 : 0.3);
    if (!works) continue;
    const aim = aimOf(found.sight, { from: nameOf(answer.from), to: nameOf(answer.to) });
    candidate.ways.push({ answer, share, cost, aim, isNext });
  }
  return asked;
}

async function check(
  compare: Compare,
  fen: string,
  pattern: Pattern,
  signal?: AbortSignal,
): Promise<{ sight: Sight; score: number } | undefined> {
  const answer = await compare(fen, { ...CHECK, signal });
  if (chanceIn(fen, answer) !== pattern) return undefined;
  const sight = seePattern(fen, answer[0], pattern);
  return sight && { sight, score: pointsOf(answer[0].score) };
}
