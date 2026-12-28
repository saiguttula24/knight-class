import {
  chanceToWin,
  explainWithoutAi,
  findFacts,
  fromMoves,
  judge,
  withHindsight,
} from '../../../../api/src/chess';
import { topicOf, viewOf } from '../../../../api/src/chess/lesson/topic';
import type { Evaluation, Explanation, Game, MomentFacts } from '../../../../api/src/contract';
import type { PlayedGame } from '../games/game';

export interface TurningPoint {
  /**
   * The own move where the rescue starts, in the position before it. If the visitor gave up or ran out of time when it was
   * their turn, it is the move that was never played.
   */
  ply: number;
  /**
   * winning: the visitor was winning, and gave it away with this move, or gave up. open: the same in a game that was open.
   * slow: the game slipped away without a big mistake. time: the position was fine, but the clock ran out.
   */
  kind: 'winning' | 'open' | 'slow' | 'time';
  chanceBefore: number;
  chanceAfter: number;
  /** The position before the move, looked at deeply */
  best: Evaluation;
  /** What happened and why, written by the code. Undefined if the move at `ply` was no mistake. */
  facts?: MomentFacts;
  words?: Explanation;
}

/** The part of the engine that this needs, so that tests can bring their own. */
export type Look = (
  fen: string,
  options: { depth: number; time: number; signal?: AbortSignal },
) => Promise<Evaluation>;

const GLANCE = { depth: 10, time: 60 };
const STUDY = { depth: 16, time: 600 };
/** Milliseconds for all glances. In a long game on a slow phone, the first moves stay out. */
const PATIENCE = 5000;

/** In points of the chance to win: from here on a player is winning, */
export const WINNING = 75;
/** with less than this the game is no longer open, */
const OPEN = 40;
/** with less than this a rescue would be no fun, */
const PLAYABLE = 25;
/** and with less than this the game is lost. */
export const LOST = 20;
/** A glance can be wrong by so much, so a smaller difference means nothing. */
const DOUBT = 5;
/** A move that gave away this much is worth a rescue, even if the code cannot name a reason. */
const BIG = 20;
/** So many moves get a deep look, because a deep look can clear one move and accuse another. */
const MOST_CHECKS = 4;

/** Undefined if there is nothing to win back. That can only happen if the game was not lost. */
export async function findTurningPoint(
  game: PlayedGame,
  look: Look,
  { signal }: { signal: AbortSignal },
): Promise<TurningPoint | undefined> {
  const review = new Review(game, look, signal);
  const wonAtTheEnd = game.result !== 'won' && (await review.findEnd(WINNING));
  if (wonAtTheEnd) return wonAtTheEnd;
  const mistake = await review.findMistake();
  if (game.result !== 'lost' || mistake?.kind === 'winning') return mistake;

  const end = await review.findEnd(OPEN);
  // Whoever gives up has often just seen their mistake. Whoever runs out of time has not.
  const hasReason = mistake && isBig(mistake) && game.ending !== 'time';
  return hasReason ? mistake : (end ?? mistake ?? review.findSlide());
}

/** The same for a move that is known already, for example from the link of a friend. A stranger can have made the link. */
export async function lookAtMove(
  game: PlayedGame,
  ply: number,
  look: Look,
  { signal }: { signal: AbortSignal },
): Promise<TurningPoint> {
  const point = await new Review(game, look, signal).lookAt(ply);
  if (point.chanceBefore >= LOST) return point;
  throw new Error('Nobody can save this king any more. Try another one.');
}

/** One game, seen by one side, from the last move to the first. It asks the engine only for the positions that it needs. */
class Review {
  private readonly played: Game;
  private readonly positions: string[];
  /** The moves of the visitor, the last one first */
  private readonly plies: number[];
  private readonly seen: Evaluation[] = [];
  private readonly studied = new Set<number>();
  private readonly end = performance.now() + PATIENCE;

  constructor(
    private readonly game: PlayedGame,
    private readonly look: Look,
    private readonly signal: AbortSignal,
  ) {
    this.played = fromMoves(game.moves);
    const { moves } = this.played;
    this.positions = [moves[0].before, ...moves.map(({ after }) => after)];
    this.plies = moves.flatMap(({ ply, color }) => (color === game.side ? [ply] : [])).reverse();
    game.scores?.forEach((score, index) => (this.seen[index + 1] = { score, line: [], depth: 0 }));
  }

  async lookAt(ply: number): Promise<TurningPoint> {
    if (ply > this.played.moves.length) return this.describeEnd(ply);
    await this.studyMove(ply);
    return this.describe(ply);
  }

  /** The visitor did not win, although the position at the end was so good: the time was over, they gave up, or it was called a draw. */
  async findEnd(least: number): Promise<TurningPoint | undefined> {
    const { length } = this.game.moves;
    const [last] = this.plies;
    if (!last || (await this.glance(length)) < least - DOUBT) return undefined;
    const point = await this.lookAt(last < length ? last + 2 : last);
    const { chanceBefore } = point;
    return chanceBefore < least ? undefined : { ...point, kind: this.kindOfEnd(chanceBefore) };
  }

  /**
   * The own move that cost the most. A small loss without a reason that the code can name teaches nobody anything, so it
   * only counts if there is nothing better.
   */
  async findMistake(): Promise<TurningPoint | undefined> {
    const checked = new Set<number>();
    const candidates = () => this.slips.filter((ply) => !checked.has(ply) || this.isMistake(ply));
    while (checked.size < MOST_CHECKS) {
      await this.scan();
      const best = candidates().find((ply) => !checked.has(ply) || isTelling(this.describe(ply)));
      if (best === undefined || checked.has(best)) break;
      checked.add(best);
      await this.studyMove(best);
    }
    const mistakes = candidates()
      .filter((ply) => checked.has(ply))
      .map((ply) => this.describe(ply));
    return mistakes.find(isTelling) ?? mistakes[0];
  }

  /** The game slipped away in small steps: the last own move at which it was still won, or else still open */
  async findSlide(): Promise<TurningPoint | undefined> {
    const isKnown = (ply: number) => this.seen[ply - 1] !== undefined;
    const last = (least: number) =>
      this.plies.find((ply) => isKnown(ply) && this.chanceAt(ply - 1) >= least);
    const ply = last(WINNING) ?? last(OPEN);
    return ply ? this.lookAt(ply) : undefined;
  }

  /**
   * A glance at every position in which the visitor had to move, from the end on, until a win was thrown away. If a deep
   * look has cleared that move, the next scan goes on to the moves before it.
   */
  private async scan(): Promise<void> {
    await this.glance(this.game.moves.length);
    for (const ply of this.plies) {
      if (!this.seen[ply - 1] && performance.now() > this.end) return;
      const before = await this.glance(ply - 1);
      if (before >= WINNING && this.costOf(ply) >= BIG) return;
    }
  }

  /**
   * The own moves that cost something, the most important one first, and of two that are as important the later one. If
   * the visitor stood about as well later on, the move has not cost the game. Whoever has not lost got everything back.
   */
  private get slips(): number[] {
    const found: number[] = [];
    let later = this.chanceAt(this.game.moves.length);
    for (const ply of this.plies.filter((ply) => this.seen[ply - 1])) {
      const before = this.chanceAt(ply - 1);
      const isGoneForGood = before > later + DOUBT || this.game.result !== 'lost';
      if (isGoneForGood && before >= PLAYABLE && this.costOf(ply) >= DOUBT) found.push(ply);
      later = Math.max(before, later);
    }
    // Winning is more fun than saving, so the position before the move counts as much as what the move has cost.
    const weightOf = (ply: number) => this.costOf(ply) + this.chanceAt(ply - 1);
    return found.sort((a, b) => weightOf(b) - weightOf(a));
  }

  /** What was gone when the visitor had to move again. A mistake that the opponent did not use cost nothing. */
  private costOf(ply: number): number {
    const next = Math.min(ply + 1, this.game.moves.length);
    return this.chanceAt(ply - 1) - this.chanceAt(next);
  }

  private describe(ply: number): TurningPoint {
    const [chanceBefore, chanceAfter] = [this.chanceAt(ply - 1), this.chanceAt(ply)];
    const [best, answer, mark] = [this.seen[ply - 1], this.seen[ply], this.markAt(ply)];
    const moment = mark && { ply, mark, chanceBefore, chanceAfter };
    const facts = moment && findFacts(this.played, moment, answer, best);
    const words = facts && explainWithoutAi(facts);
    const hasLostIt = this.isMistake(ply) && chanceBefore >= OPEN;
    const kind = !hasLostIt ? 'slow' : chanceBefore >= WINNING ? 'winning' : 'open';
    return { ply, kind, chanceBefore, chanceAfter, best, facts, words };
  }

  /** The visitor did not play the move at `ply` any more. */
  private async describeEnd(ply: number): Promise<TurningPoint> {
    await this.study(ply - 1);
    const chance = this.chanceAt(ply - 1);
    const [best, kind] = [this.seen[ply - 1], this.kindOfEnd(chance)];
    return { ply, kind, chanceBefore: chance, chanceAfter: chance, best };
  }

  private kindOfEnd(chance: number): TurningPoint['kind'] {
    if (this.game.ending === 'time') return 'time';
    return chance >= WINNING ? 'winning' : 'open';
  }

  private chanceAt = (index: number) => chanceToWin(this.seen[index].score, this.game.side);
  private lossAt = (ply: number) => this.chanceAt(ply - 1) - this.chanceAt(ply);
  private markAt = (ply: number) => judge(this.seen[ply - 1], this.seen[ply], this.game.side);
  private isMistake = (ply: number) => ['?', '??'].includes(this.markAt(ply) ?? '');

  private async glance(index: number): Promise<number> {
    this.seen[index] ??= await this.look(this.positions[index], { ...GLANCE, signal: this.signal });
    return this.chanceAt(index);
  }

  /** Both positions around a move. If the answer in the game was stronger than expected, the engine learns from it. */
  private async studyMove(ply: number): Promise<void> {
    await this.study(ply - 1);
    await this.study(ply);
    if (this.seen[ply + 1] && this.lossAt(ply + 1) > DOUBT) await this.study(ply + 1);
    const around = { ...this.played, moves: this.played.moves.slice(ply - 1, ply + 1) };
    Object.assign(this.seen, withHindsight(around, this.seen));
  }

  private async study(index: number): Promise<void> {
    if (this.studied.has(index)) return;
    this.studied.add(index);
    this.seen[index] = await this.look(this.positions[index], { ...STUDY, signal: this.signal });
  }
}

const isBig = ({ chanceBefore, chanceAfter }: TurningPoint): boolean =>
  chanceBefore - chanceAfter >= BIG;

const isTelling = (point: TurningPoint): boolean =>
  isBig(point) || (!!point.facts && topicOf(viewOf(point.facts)) !== 'position');
