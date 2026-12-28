import { chanceToWin } from '../../../../api/src/chess';
import type { Color, Evaluation, Score } from '../../../../api/src/contract';
import { LOST, WINNING } from './turning-point';

// What a good move is, and when a rescue is over. All numbers are points of the chance to win.

/** A good move gives away less than this, compared with the best one. From here on the lessons call it a mistake, */
const TOLERANCE = 10;
/** but the move that lost the game is less welcome, because everybody knows that it was a mistake. */
const TOLERANCE_FOR_THE_GAME = 5;
/** With more than this, every way to win is fine. The lessons do not call it a mistake either. */
const CLEARLY_WON = 85;
/** If a won game slips so far, or any game would be lost, only a move that is nearly the best one is good enough. */
const SLIPPING = 8;
const NEARLY_BEST = 2;

const STEPS = { fromWinning: 3, fromOpen: 6 };
/** The opponent gives up when nobody would play on, */
const HOPELESS = { moves: 3, chance: 95 };
/** after six good moves a little earlier, */
const TIRED = { moves: 6, chance: 80 };
/** and then as soon as the visitor is about as far ahead as at the start, so that nobody has to play a whole endgame. */
const EXHAUSTED = { moves: 12, below: 5 };

export interface Terms {
  side: Color;
  /** Chance to win at the start of the rescue */
  start: number;
  /** So many good moves are needed */
  goal: number;
}

export interface Verdict {
  isBest: boolean;
  isGood: boolean;
  chance: number;
  /** Compared with the best move */
  loss: number;
  /** What the engine says about the position after the move */
  played: Evaluation;
}

export const goalFor = (start: number): number =>
  start >= WINNING ? STEPS.fromWinning : STEPS.fromOpen;

/** `best` is what the engine says about the position before the move. */
export function judgeMove(
  best: Evaluation,
  played: Evaluation,
  { side, start }: Terms,
  isFromGame = false,
): Verdict {
  const chance = chanceToWin(played.score, side);
  const loss = chanceToWin(best.score, side) - chance;
  const isLow = chance < (start >= WINNING ? start - SLIPPING : LOST);
  const usual = isFromGame ? TOLERANCE_FOR_THE_GAME : TOLERANCE;
  const isEasyWin = chance > CLEARLY_WON && !isFromGame;
  const isGood = isEasyWin || loss < (isLow ? NEARLY_BEST : usual);
  // Of two ways to force checkmate, one can take much longer.
  const isBest = loss <= 0 && 'cp' in best.score;
  return { isBest, isGood, chance, loss, played };
}

/** The king is lost, although every move was good. */
export const isLost = (chance: number): boolean => chance < LOST;
/** So close to a checkmate, the opponent plays on and lets the visitor have it. */
export const isNearlyMate = (score: Score): boolean => 'mate' in score && Math.abs(score.mate) <= 2;

/** Undefined as long as the game goes on. After twelve good moves it is over in any case. */
export function endingFor(
  goodMoves: number,
  chance: number,
  { start, goal }: Terms,
  isMateComing = false,
): 'gave-up' | 'held' | 'too-hard' | undefined {
  if (isLost(chance)) return 'too-hard';
  if (isMateComing && goodMoves < TIRED.moves) return undefined;
  if (goodMoves >= Math.min(goal, HOPELESS.moves) && chance >= HOPELESS.chance) return 'gave-up';
  if (start < WINNING) return goodMoves >= goal ? 'held' : undefined;
  if (goodMoves >= TIRED.moves && chance >= TIRED.chance) return 'gave-up';
  if (goodMoves < EXHAUSTED.moves) return undefined;
  return chance >= start - EXHAUSTED.below ? 'gave-up' : 'held';
}
