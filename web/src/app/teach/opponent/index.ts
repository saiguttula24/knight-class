import { chanceToWin } from '../../../../../api/src/chess';
import type {
  Chance,
  Compare,
  CreateOpponent,
  Pattern,
  Reply,
  Start,
  TeachingOpponent,
  Thought,
  Verdict,
} from '../contract';
import { goOn, type Aim } from './aim';
import { stepOf } from './options';
import { seePattern } from './sight';
import { startsOf } from './starts';
import { think, type Decision } from './think';
import { chanceFrom, explain } from './words';

/** In points of the chance to win: a move that gives away less than this is about as strong as the best one. */
const TOLERANCE = 3;
const VERDICT = { lines: 1, depth: 14, time: 800 };

export const createOpponent: CreateOpponent = (compare, random = Math.random) =>
  new Teacher(compare, random);

class Teacher implements TeachingOpponent {
  private pattern: Pattern = 'fork';
  private aim?: Aim;
  private turn = 0;

  constructor(
    private readonly compare: Compare,
    private readonly random: () => number,
  ) {}

  begin(pattern: Pattern): Start {
    this.pattern = pattern;
    this.aim = undefined;
    this.turn = 0;
    const starts = startsOf(pattern);
    return starts[Math.floor(this.random() * starts.length)];
  }

  async reply(fen: string, signal?: AbortSignal): Promise<Reply> {
    const { compare, pattern, random } = this;
    const turn = this.turn + 1;
    const old = this.aim && goOn(this.aim, fen);
    const decision = await think({ compare, fen, pattern, turn, aim: old, random, signal });
    this.turn = turn;
    this.aim = decision.aim;
    const { uci, after } = decision.step.move;
    const thought = thoughtOf(fen, decision, old);
    return { uci, thought, ...(decision.seen && { chance: chanceFrom(after, decision.seen) }) };
  }

  async judge(chance: Chance, uci: string, signal?: AbortSignal): Promise<Verdict> {
    const { san, after } = stepOf(chance.fen, uci).move;
    if (uci === chance.uci) return { kind: 'seen', text: `${san} is the move I was hoping for.` };
    const [best] = await this.compare(chance.fen, { ...VERDICT, signal });
    const [answer] = await this.compare(after, { ...VERDICT, signal });
    const loss = chanceToWin(best.score, 'white') - chanceToWin(answer.score, 'white');
    if (loss >= TOLERANCE) return { kind: 'overlooked', text: `After ${san}, the chance is gone.` };
    const line = [uci, ...answer.line];
    return seePattern(chance.fen, { ...answer, line }, chance.pattern)
      ? { kind: 'seen', text: `${san} uses the same idea and is about as strong.` }
      : { kind: 'as-good', text: `${san} is another way, and it is about as strong.` };
  }
}

function thoughtOf(fen: string, decision: Decision, old: Aim | undefined): Thought {
  const { step, aim, hope, looked } = decision;
  // A piece that has to come back to its square cannot be drawn as a line.
  const isDrawn = aim && aim.from !== aim.to;
  return {
    fen,
    number: Number(fen.split(' ')[5]),
    uci: step.move.uci,
    san: step.move.san,
    ...explain(decision, old),
    ...(isDrawn && { plan: { from: aim.from, to: aim.to, targets: aim.targets } }),
    hope: Math.round(100 * hope),
    looked,
  };
}
