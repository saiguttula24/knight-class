import { chanceToWin, describeMove, readGame } from '../../src/chess';
import { other } from '../../src/chess/board';
import type { Color, Evaluation, GameMove } from '../../src/contract';
import type { Engine } from '../../../web/src/app/engine/engine';
import { GameBoard } from '../../../web/src/app/rescue/game-board';
import { OPENINGS } from './openings';
import { LEVELS, NO_LIMIT, choose, hasReason, think, type Level, type Thought } from './people';
import { createRandom } from './random';

/** A game that the engine has played against itself, and what could have happened in it */
export interface MadeGame {
  id: number;
  levels: Record<Color, Level>;
  moves: string[];
  finds: Find[];
}

/** A moment for a king: one player makes a natural mistake, and the other one does not see the chance and throws it away. */
export interface Find {
  /** The number of the game and the half-move of the slip */
  id: string;
  ply: number;
  /** The mistake that gives the chance. The player could have made it here, and sometimes did. */
  gift: string;
  /** The move that throws the win away */
  slip: string;
  /** Chance to win for the side that slips */
  before: number;
  after: number;
  /** What the engine says before the slip and after it */
  best: Evaluation;
  answer: Evaluation;
  /** So many moves keep the win, one or two */
  good: number;
  /** How early the gift and the slip come to the mind of the player, 0 for the first thought */
  ranks: { slip: number; gift: number };
}

const LONGEST_GAME = 100;
/** In points of the chance to win: somebody gives up after so many turns with less than this. */
const HOPELESS = { chance: 4, turns: 3 };
/** Before that, everything is an opening trap. */
const FIRST_PLY = 13;

/** So many moves of a player are looked at, if they cost at most so much more than the first thought, in hundredths of a pawn. */
const GIFTS = { most: 4, cost: 130 };
const SLIPS = { most: 6, cost: 220 };
/** Whoever is so far ahead cannot lose the game with one natural mistake. */
const FAR_AHEAD = 350;

/** In points of the chance to win: from here on a king is worth the search, */
const WINNING = 82;
/** the slip has to leave less than this, */
const LEFT = 58;
/** a later thought is only taken if it costs so much more, */
const MUCH_WORSE = 15;
/** and a move that is worse by less than this is another way to win. */
const ABOUT_AS_GOOD = 12;
/** A first look can be wrong by this much. */
const DOUBT = 7;

/** Every game has its own random numbers, so it comes out the same without the games before it. */
export async function playAndSearch(id: number, engine: Engine): Promise<MadeGame> {
  const random = createRandom(id);
  const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)];
  const levels = pickLevels(pick);
  const board = new GameBoard(readGame(pick(OPENINGS)).moves.map(({ uci }) => uci));
  const finds: Find[] = [];
  let turnsWithoutHope = 0;
  while (!board.end && board.moves.length < LONGEST_GAME) {
    const { fen, toMove } = board, level = levels[toMove];
    const thoughts = await think(fen, level, engine, board.moves.at(-1));
    const hasHope = chanceToWin({ cp: thoughts[0].value }, 'white') >= HOPELESS.chance;
    if (!hasHope && ++turnsWithoutHope > HOPELESS.turns) break;
    const ply = board.moves.length + 1;
    if (ply >= FIRST_PLY) {
      const found = await searchAt(fen, ply, thoughts, levels[other(toMove)], engine);
      finds.push(...found.map((find) => ({ id: `${id}-${find.ply}`, ...find })));
    }
    board.play(choose(thoughts, level, random));
  }
  return { id, levels, moves: board.moves.map(({ uci }) => uci), finds };
}

/** Two players of about the same strength */
function pickLevels(pick: <T>(items: readonly T[]) => T): Record<Color, Level> {
  const white = LEVELS.indexOf(pick(LEVELS));
  const black = Math.min(LEVELS.length - 1, Math.max(0, white + pick([-1, 0, 0, 1])));
  return { white: LEVELS[white], black: LEVELS[black] };
}

/** What the player to move could give away here, and how the other one, who has this level, could miss it */
async function searchAt(fen: string, ply: number, thoughts: Thought[], level: Level, engine: Engine): Promise<Omit<Find, 'id'>[]> {
  const finds: Omit<Find, 'id'>[] = [];
  for (const [rank, { uci, value }] of thoughts.slice(0, GIFTS.most).entries()) {
    if (thoughts[0].value - value > GIFTS.cost) break;
    const gift = { ply, ...describeMove(fen, uci) };
    if (value > FAR_AHEAD || gift.san.endsWith('#')) continue;
    const { score } = await engine.evaluate(gift.after, { depth: 8, time: NO_LIMIT });
    if (chanceToWin(score, other(gift.color)) < WINNING - DOUBT) continue;
    const find = await findSlip(gift, level, engine);
    if (find) finds.push({ ...find, ranks: { ...find.ranks, gift: rank } });
  }
  return finds;
}

async function findSlip(gift: GameMove, level: Level, engine: Engine): Promise<Omit<Find, 'id'> | undefined> {
  const { after: fen, ply } = gift, side = other(gift.color);
  const chanceOf = ({ score }: Evaluation) => chanceToWin(score, side);
  const waysToWin = await findWaysToWin(fen, side, engine);
  if (waysToWin.length === 0) return undefined;

  const [best] = waysToWin, before = chanceOf(best);
  const thoughts = await think(fen, level, engine, gift);
  const others = thoughts.filter(({ uci }) => !waysToWin.some(({ line }) => line[0] === uci));
  let found: Omit<Find, 'id'> | undefined;
  for (const [rank, { uci, value }] of others.slice(0, SLIPS.most).entries()) {
    if (others[0].value - value > SLIPS.cost) break;
    const slip = describeMove(fen, uci);
    if (!hasReason(slip)) continue;
    const glance = await engine.evaluate(slip.after, { depth: 8, time: NO_LIMIT });
    if (chanceOf(glance) > LEFT + DOUBT) continue;
    const answer = await engine.evaluate(slip.after, { depth: 12, time: NO_LIMIT });
    const after = chanceOf(answer);
    if (after > (found ? found.after - MUCH_WORSE : LEFT)) continue;
    found = { ply: ply + 1, gift: gift.uci, slip: uci, before, after, best, answer, good: waysToWin.length, ranks: { slip: rank, gift: 0 } };
  }
  return found;
}

/** The one or two moves that win. Empty if nothing wins, or if nearly everything does. */
async function findWaysToWin(fen: string, side: Color, engine: Engine): Promise<Evaluation[]> {
  const look = async (depth: number, isFresh: boolean) => {
    const seen = await engine.compare(fen, { depth, lines: 3, isFresh, time: NO_LIMIT });
    const chances = seen.map(({ score }) => chanceToWin(score, side));
    return seen.filter((_, index) => chances[0] >= WINNING && chances[0] - chances[index] < ABOUT_AS_GOOD);
  };
  if ((await look(7, true)).length > 2) return [];
  const ways = await look(11, false);
  return ways.length > 2 ? [] : ways;
}
