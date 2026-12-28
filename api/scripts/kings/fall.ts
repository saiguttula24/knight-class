import { chanceToWin } from '../../src/chess';
import type { Engine } from '../../../web/src/app/engine/engine';
import type { PlayedGame } from '../../../web/src/app/games/game';
import { GameBoard } from '../../../web/src/app/rescue/game-board';
import { NO_LIMIT, choose, think } from './people';
import { createRandom } from './random';
import type { Find, MadeGame } from './search';

/** So many half-moves after the slip, the game has to be lost. */
const LONGEST = 32;
/** In points of the chance to win: with less, nobody plays on, */
const HOPELESS = 6;
/** and with more, the king would be back on its feet. */
const SAVED = 68;
/** So close to a checkmate, nobody gives up. */
const NEARLY_MATE = 2;
const TRIES = 3;

/** The game goes on after the slip. The winner makes no mistake any more, and the loser is still thinking about the last one. */
export async function fall(made: MadeGame, find: Find, engine: Engine): Promise<PlayedGame | undefined> {
  for (let attempt = 0; attempt < TRIES; attempt++) {
    const game = await playOn(made, find, createRandom(1000 * made.id + 10 * find.ply + attempt), engine);
    if (game) return game;
  }
  return undefined;
}

/** Undefined if it takes too long, or if the loser does not lose */
async function playOn({ moves }: MadeGame, { id, ply, gift, slip }: Find, random: () => number, engine: Engine): Promise<PlayedGame | undefined> {
  const board = new GameBoard([...moves.slice(0, ply - 2), gift]);
  const side = board.toMove;
  const finish = (ending: PlayedGame['ending']): PlayedGame =>
    ({ id: `ours:${id}`, from: 'ours', side, opponent: '', moves: board.moves.map(({ uci }) => uci), result: 'lost', ending });
  board.play(slip);
  let turnsWithoutHope = 0;
  while (!board.end && board.moves.length <= ply + LONGEST) {
    // Every turn begins with an engine that remembers nothing, so that a king does not depend on the one before.
    const thoughts = await think(board.fen, 'beginner', engine, board.moves.at(-1));
    const { score, line } = await engine.evaluate(board.fen, { depth: 12, time: NO_LIMIT });
    if (board.toMove !== side) {
      board.play(line[0]);
      continue;
    }
    const chance = chanceToWin(score, side);
    if (chance > SAVED) return undefined;
    const isNearlyMate = 'mate' in score && Math.abs(score.mate) <= NEARLY_MATE;
    if (chance < HOPELESS && !isNearlyMate && ++turnsWithoutHope > 1) return finish('resigned');
    board.play(choose(thoughts, 'beginner', random));
  }
  return board.end === 'mate' && board.toMove === side ? finish('mate') : undefined;
}
