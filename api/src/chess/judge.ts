import type { Color, Evaluation, Game, GameMove, Mark, Moment, Score } from '../contract';
import { Chess } from 'chess.js';

/** From here on the game is decided, and a small loss is nothing to learn from */
const WON = 85;
const LOST = 15;
/** In the first moves of a game even good books play gambits that an engine does not like, so only a blunder counts */
const BOOK_PLIES = 6;
/** If a move turns out so much better than expected, the engine had overlooked it */
const SURPRISE = 5;

/** In points of the chance to win, the same steps as on Lichess */
const MARKS: [loss: number, mark: Mark][] = [[15, '??'], [10, '?'], [5, '?!']];
/** An inaccuracy that costs less is only worth a lesson if there is nothing else */
const WORTH_A_LESSON = 7;
/** Such a small slip teaches more while the game is still open than in a position that is nearly lost */
const STILL_OPEN = 30;
/** If a closer look still prefers the move that was played, nobody can show a better one, so it makes no lesson. A shorter search has to look again. */
const CLOSE_LOOK = 14;

/** 0 to 100, the formula of Lichess. A forced mate is 100 or 0. */
export function chanceToWin(score: Score, color: Color): number {
  const white = 'mate' in score
    ? (score.mate > 0 ? 100 : 0)
    : 100 / (1 + Math.exp(-0.00368208 * score.cp));
  return color === 'white' ? white : 100 - white;
}

/** Undefined for a good move, and for moves that change nothing: the game stays won, or it was lost already. */
export function judge(before: Evaluation, after: Evaluation, color: Color): Mark | undefined {
  const [had, has] = [chanceToWin(before.score, color), chanceToWin(after.score, color)];
  if (had < LOST || has > WON) return undefined;
  return MARKS.find(([lost]) => had - has >= lost)?.[1];
}

/** The moves that teach the most, in the order of the game. `evaluations` has one entry for every position, the starting position first. */
export function pickMoments(game: Game, evaluations: Evaluation[], side: Color | 'both', max = 3): Moment[] {
  const seen = withHindsight(game, evaluations);
  const losses = findLosses(game, seen, side).sort((a, b) => loss(b) - loss(a) || a.ply - b.ply);
  const chosen: Moment[] = [];
  for (const moment of withoutNitpicks(losses)) {
    if (chosen.length >= max) break;
    if (!chosen.some((one) => isSameMistake(one, moment, seen))) chosen.push(moment);
  }
  return chosen.sort((a, b) => a.ply - b.ply);
}

/**
 * A short search can overlook a queen sacrifice that wins at once. If a player found it, the game itself shows
 * what the position before it was worth, and that the move that allowed it was a mistake.
 */
export function withHindsight(game: Game, evaluations: Evaluation[]): Evaluation[] {
  const seen = [...evaluations];
  for (const move of [...game.moves].reverse()) {
    const before = seen[move.ply - 1];
    const after = overByRules(move) ?? seen[move.ply];
    if (!before || !after) continue;
    if (chanceToWin(after.score, move.color) - chanceToWin(before.score, move.color) < SURPRISE) continue;
    seen[move.ply - 1] = { score: oneMoveEarlier(after.score, move), line: [move.uci, ...after.line], depth: after.depth };
  }
  return seen;
}

function oneMoveEarlier(score: Score, move: GameMove): Score {
  if ('cp' in score) return score;
  return { mate: move.san.endsWith('#') ? score.mate : score.mate + Math.sign(score.mate) };
}

const loss = (moment: Moment): number => moment.chanceBefore - moment.chanceAfter;

/** Next to a blunder, an inaccuracy only distracts. Expects the biggest loss first. */
function withoutNitpicks(losses: Moment[]): Moment[] {
  const hasBlunder = losses[0]?.mark === '??';
  const worthy = losses.filter((moment) => moment.mark !== '?!' || (!hasBlunder && loss(moment) >= WORTH_A_LESSON));
  if (worthy.length > 0) return worthy;
  const open = losses.filter((moment) => moment.chanceBefore >= STILL_OPEN);
  return (open.length > 0 ? open : losses).slice(0, 1);
}

function findLosses(game: Game, evaluations: Evaluation[], side: Color | 'both'): Moment[] {
  return game.moves.flatMap((move) => {
    const before = evaluations[move.ply - 1];
    const after = overByRules(move) ?? evaluations[move.ply];
    if (!before || !after || (side !== 'both' && side !== move.color)) return [];
    const mark = judge(before, after, move.color);
    const isBook = mark !== '??' && move.ply <= BOOK_PLIES;
    const isBestKnown = before.line[0] === move.uci && before.depth >= CLOSE_LOOK;
    if (!mark || isBook || isBestKnown) return [];
    return [{ ply: move.ply, mark, chanceBefore: chanceToWin(before.score, move.color), chanceAfter: chanceToWin(after.score, move.color) }];
  });
}

/** What the rules say if the move ended the game */
function overByRules(move: GameMove): Evaluation | undefined {
  if (move.san.endsWith('#')) return { score: { mate: move.color === 'white' ? 1 : -1 }, line: [], depth: 0 };
  const chess = new Chess(move.after);
  return chess.isStalemate() || chess.isInsufficientMaterial() ? { score: { cp: 0 }, line: [], depth: 0 } : undefined;
}

/** A piece that hangs for two moves, or a chance that is missed twice, is one lesson and not two. */
function isSameMistake(one: Moment, two: Moment, evaluations: Evaluation[]): boolean {
  if (Math.abs(one.ply - two.ply) > 4) return false;
  const [answer, better] = keyMoves(one, evaluations);
  return keyMoves(two, evaluations).some((move) => move !== undefined && (move === answer || move === better));
}

/** The answer that punishes the move, and the move that was better */
const keyMoves = (moment: Moment, evaluations: Evaluation[]): (string | undefined)[] =>
  [evaluations[moment.ply]?.line[0], evaluations[moment.ply - 1]?.line[0]];
