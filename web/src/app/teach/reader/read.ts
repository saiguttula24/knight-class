import { chanceToWin, fromMoves } from '../../../../../api/src/chess';
import type { Evaluation, GameMove } from '../../../../../api/src/contract';
import type { PlayedGame } from '../../games/game';
import type { CompareOptions, PastChance, ReadGame, ReadGames } from '../contract';
import { chanceIn, isCandidate, mightHoldAChance } from './chance';

/** Enough for the line of a game */
const GLANCE = { lines: 1, depth: 7, time: 150 };
/**
 * Two looks at the few positions where the board allows a chance: a short one to see if it is among the two best moves, and
 * a careful one to be sure. Without the memory of earlier searches, the same game always gets the same answer.
 */
const LOOK = { lines: 2, depth: 8, time: 300, isFresh: true };
const STUDY = { lines: 2, depth: 12, time: 1500, isFresh: true };
/** In points of the chance to win: a move that gives away less than this is about as strong as the best one. */
const TOLERANCE = 3;

type Ask = (fen: string, options: CompareOptions) => Promise<Evaluation[]>;

/** Reads one game after the other: its line, and the chances that the pupil saw or overlooked. */
export const readGames: ReadGames = async (games, compare, { onGame, signal } = {}) => {
  const ask: Ask = (fen, options) => {
    signal?.throwIfAborted();
    return compare(fen, { ...options, signal });
  };
  const reads: ReadGame[] = [];
  for (const game of games) {
    const { moves } = fromMoves(game.moves);
    const line = await drawLine(game, moves, ask);
    const read = { game, line, chances: await findChances(game, moves, ask) };
    reads.push(read);
    onGame?.(read);
  }
  return reads;
};

/** The site knows the scores of some games already. They are better than a glance. */
async function drawLine(
  { side, scores }: PlayedGame,
  moves: GameMove[],
  ask: Ask,
): Promise<number[]> {
  const line: number[] = [];
  for (const [index, fen] of [moves[0].before, ...moves.map(({ after }) => after)].entries()) {
    const score = scores?.[index - 1] ?? (await ask(fen, GLANCE))[0].score;
    line.push(chanceToWin(score, side));
  }
  return line;
}

async function findChances(
  { side }: PlayedGame,
  moves: GameMove[],
  ask: Ask,
): Promise<PastChance[]> {
  const chances: PastChance[] = [];
  for (const move of moves) {
    if (move.color !== side || !mightHoldAChance(move.before)) continue;
    const chance = await study(move, ask);
    if (chance) chances.push(chance);
  }
  return chances;
}

async function study(move: GameMove, ask: Ask): Promise<PastChance | undefined> {
  const { ply, before: fen, uci: played } = move;
  const look = await ask(fen, LOOK);
  if (!look.some(({ line }) => isCandidate(fen, line[0]))) return undefined;
  const answer = await ask(fen, STUDY);
  const pattern = chanceIn(fen, answer);
  if (!pattern) return undefined;
  const best = answer[0].line[0];
  const wasSeen = played === best || (await isAsStrong(move, answer[0], ask));
  return { pattern, ply, fen, best, played, wasSeen };
}

async function isAsStrong(
  { after, color }: GameMove,
  best: Evaluation,
  ask: Ask,
): Promise<boolean> {
  const [answer] = await ask(after, { ...STUDY, lines: 1 });
  return chanceToWin(best.score, color) - chanceToWin(answer.score, color) < TOLERANCE;
}
