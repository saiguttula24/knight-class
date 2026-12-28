import { chanceToWin, readGame } from '../../src/chess';
import { other } from '../../src/chess/board';
import type { Evaluation } from '../../src/contract';
import type { Engine } from '../../../web/src/app/engine/engine';
import type { FinishedGame } from '../../../web/src/app/games/side';
import { GameBoard } from '../../../web/src/app/rescue/game-board';
import { chooseMove, FINISHER, isFarAhead, strengthOf } from '../../../web/src/app/rescue/opponent';
import { isNearlyMate } from '../../../web/src/app/rescue/rules';
import { OPENINGS } from '../kings/openings';
import { createRandom } from '../kings/random';

/** Both players are beginners of about this rating. */
const BEGINNER = strengthOf(1000);
/** All moves for a beginner, and the best ones for somebody who only has to finish a game that is won */
const LINES = { beginner: 60, finisher: 12 };
/** In points of the chance to win: whoever has less than this in two of their turns, one after the other, gives up. */
const HOPELESS = { chance: 2, turns: 2 };
/** The engine stops at a depth and never at a time, so that the same games come out on every computer. */
const NO_LIMIT = 900_000;

/** Every game begins with another opening, until all of them have been on the board. */
const openings = shuffle(OPENINGS, createRandom(0));

/** A game between two beginners, up to its natural end: checkmate, a draw by the rules, or somebody gives up. */
export async function playGame(number: number, engine: Engine): Promise<FinishedGame> {
  const random = createRandom(number);
  const opening = readGame(openings[(number - 1) % openings.length]);
  const board = new GameBoard(opening.moves.map(({ uci }) => uci));
  const turnsWithoutHope = { white: 0, black: 0 };
  const finish = (end: Pick<FinishedGame, 'ending' | 'winner'>): FinishedGame => ({
    players: { white: { name: 'Computer' }, black: { name: 'Computer' } },
    moves: board.moves.map(({ uci }) => uci),
    ...end,
  });

  while (!board.end) {
    const { fen, toMove } = board;
    const { score } = await engine.evaluate(fen, { depth: 10, time: NO_LIMIT });
    const hasHope = chanceToWin(score, toMove) > HOPELESS.chance || isNearlyMate(score);
    turnsWithoutHope[toMove] = hasHope ? 0 : turnsWithoutHope[toMove] + 1;
    if (turnsWithoutHope[toMove] === HOPELESS.turns) {
      return finish({ ending: 'resigned', winner: other(toMove) });
    }
    board.play(await chooseLikeABeginner(fen, engine, random));
  }
  return finish(
    board.end === 'mate' ? { ending: 'mate', winner: other(board.toMove) } : { ending: 'draw' },
  );
}

/** The same steps as in a match on the website */
async function chooseLikeABeginner(fen: string, engine: Engine, random: () => number): Promise<string> {
  const see = (depth: number, lines: number): Promise<Evaluation[]> =>
    engine.compare(fen, { depth, lines, isFresh: true, time: NO_LIMIT });
  const seen = await see(BEGINNER.depth, LINES.beginner);
  if (!isFarAhead(fen, seen)) return chooseMove(fen, seen, BEGINNER, random).line[0];
  return chooseMove(fen, await see(FINISHER.depth, LINES.finisher), FINISHER, random).line[0];
}

function shuffle<T>(items: T[], random: () => number): T[] {
  return items
    .map((item) => ({ item, place: random() }))
    .sort((one, two) => one.place - two.place)
    .map(({ item }) => item);
}
