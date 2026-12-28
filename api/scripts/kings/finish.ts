import { chanceToWin, describeMove, fromMoves } from '../../src/chess';
import type { GameMove } from '../../src/contract';
import type { Engine } from '../../../web/src/app/engine/engine';
import type { PlayedGame } from '../../../web/src/app/games/game';
import { pack, type PackedPoint } from '../../../web/src/app/kings/pack';
import { lookAtMove } from '../../../web/src/app/rescue/turning-point';
import { beautyOf, type Beauty } from './beauty';
import { fall } from './fall';
import { LEVELS, NO_LIMIT, chancesOf, think } from './people';
import type { Find, MadeGame } from './search';
import { tryOut, type Tryout } from './tryout';

/** A king that has fallen, with everything that helps a person to choose the best ones */
export interface FallenKing extends Beauty {
  id: string;
  game: PlayedGame;
  point: PackedPoint;
  /** The best moves, and the chance to win after each of them */
  ways: [san: string, chance: number][];
  /** So many of a hundred players of every level find a good move at once, beginners first */
  ease: number[];
  tryouts: Tryout[];
}

const WAYS = { depth: 14, lines: 4, isFresh: true, time: NO_LIMIT };
/** What a rescue calls a good move, in points of the chance to win */
const GOOD = { loss: 8, clearlyWon: 85 };
const TRYOUTS = 2;

/** The game is lost, the engine looks at the slip once more, and somebody wins it back. */
export async function finish(made: MadeGame, find: Find, engine: Engine): Promise<FallenKing | undefined> {
  const game = await fall(made, find, engine);
  if (!game) return undefined;
  const { moves } = fromMoves(game.moves), [last, { before: fen, color }] = moves.slice(find.ply - 2, find.ply);
  const seen = await engine.compare(fen, WAYS);
  const ways = seen.map(({ line: [uci], score }) => ({ uci, chance: chanceToWin(score, color) }));
  const good = ways.filter(({ chance }) => ways[0].chance - chance < GOOD.loss || chance > GOOD.clearlyWon).map(({ uci }) => uci);
  const ease = await easeOf(fen, good, last, engine);

  const look = (position: string, { depth }: { depth: number }) => engine.evaluate(position, { depth, time: NO_LIMIT });
  const point = await lookAtMove(game, find.ply, look, { signal: new AbortController().signal });
  const tryouts: Tryout[] = [];
  while (tryouts.length < TRYOUTS) tryouts.push(await tryOut(game, point, engine));
  return {
    id: find.id, ...beautyOf(made, find), game, point: pack(point),
    ways: ways.map(({ uci, chance }) => [describeMove(fen, uci).san, Math.round(chance)]),
    ease, tryouts,
  };
}

async function easeOf(fen: string, good: string[], last: GameMove, engine: Engine): Promise<number[]> {
  const ease: number[] = [];
  for (const level of LEVELS) {
    const thoughts = await think(fen, level, engine, last), chances = chancesOf(thoughts, level);
    const found = thoughts.reduce((sum, { uci }, index) => sum + (good.includes(uci) ? chances[index] : 0), 0);
    ease.push(Math.round(100 * found));
  }
  return ease;
}
