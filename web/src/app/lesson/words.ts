import { other } from '../../../../api/src/chess/board';
import { NAME } from '../../../../api/src/chess/words';
import type { Color, Game, GameMove, Line, Mark, MomentFacts } from '../../../../api/src/contract';
import type { CoachState } from '../coach/coach';
import { numberOf } from '../text/moves-in-text';
import type { Try } from './steps';

export const MARK_NAME: Record<Mark, string> = {
  '?!': 'an inaccuracy',
  '?': 'a mistake',
  '??': 'a blunder',
};

/** "Black's chance to win fell from 62 to 18 in 100." */
export function sayLoss(facts: MomentFacts): string {
  const [before, after] = [Math.round(facts.chanceBefore), Math.round(facts.chanceAfter)];
  return `${NAME[facts.move.color]}'s chance to win fell from ${before} to ${after} in 100.`;
}

const NOT_YET = ['Not this one.', 'Not that one either.', 'Not yet. This is a hard one.'];

/**
 * What the pupil hears after a try. Moves are written as SAN, so the page can turn them into buttons.
 * `wrongBefore` counts the tries that failed earlier.
 */
export function sayTry(tried: Try, facts: MomentFacts, wrongBefore: number): string {
  const [own] = tried.line.moves;
  const best = facts.better.moves[0];
  if (tried.verdict === 'best') return `Yes. ${own.san} is the best move.`;
  if (tried.verdict === 'good')
    return `Yes, ${own.san} is a good move. The engine likes ${best.san} a little more.`;
  const opening =
    tried.verdict === 'game'
      ? `${own.san} is the move from the game.`
      : NOT_YET[Math.min(wrongBefore, NOT_YET.length - 1)];
  return `${opening} ${sayAnswer(tried.line, facts)}`;
}

/** "What about Nxc7? Black answers Bxc7 and wins a knight for a pawn." A move that the coach tried with the engine. */
export const sayTriedByCoach = (line: Line, facts: MomentFacts): string =>
  `What about ${line.moves[0].san}? ${sayAnswer(line, facts)}`;

/** One sentence about what the opponent does, and what the pupil is left with */
function sayAnswer(line: Line, facts: MomentFacts): string {
  const [own, answer] = line.moves;
  const [opponent, reply] = [other(own.color), answer?.san];
  const answers = reply ? `${NAME[opponent]} answers ${reply}` : undefined;
  if (reply?.endsWith('#')) return `${answers}, and that is checkmate.`;
  if (answers && isMateFor(line, opponent)) return `${answers} and can force checkmate.`;
  const gain = gainOf(line, opponent);
  if (answers && gain) return `${answers} and ${gain}`;
  const [left, best] = [Math.round(line.chance), Math.round(facts.better.chance)];
  const falls = `${NAME[other(opponent)]}'s chance to win falls from ${best} to ${left} in 100.`;
  return answers ? `${answers}. ${falls}` : falls;
}

function isMateFor(line: Line, color: Color): boolean {
  return (
    'mate' in line.score && line.score.mate !== 0 && line.score.mate > 0 === (color === 'white')
  );
}

/** 'wins a bishop for a pawn.' if the code has proved that the opponent wins material */
function gainOf(line: Line, opponent: Color): string | undefined {
  const start = `${NAME[opponent]} `;
  return line.material?.startsWith(start) ? line.material.slice(start.length) : undefined;
}

/** "The engine's move is Nf3." */
export const sayShown = (facts: MomentFacts): string =>
  `The engine plays ${facts.better.moves[0].san} here.`;

/** Words for the share of White, 0 to 100 */
export function sayWhoIsAhead(whiteChance: number): string {
  const [side, chance] = whiteChance >= 50 ? ['White', whiteChance] : ['Black', 100 - whiteChance];
  if (chance >= 90) return `${side} is winning`;
  if (chance >= 70) return `${side} is clearly better`;
  if (chance >= 57) return `${side} is a little better`;
  return 'The game is level';
}

/** Under the curve: 'After 14… Qxb2. Black is clearly better.' A game that is over has a result and no chances. */
export function sayStanding(game: Game, index: number, whiteChance?: number): string {
  const position = sayPosition(game, index);
  if (game.moves[index - 1]?.san.endsWith('#')) return `${position}. That is checkmate.`;
  return whiteChance === undefined ? position : `${position}. ${sayWhoIsAhead(whiteChance)}.`;
}

/** 'Looking at move 23 of 40', and 'Looking again at move 14' when the engine comes back for a deeper search */
export function sayProgress(index: number, positions: number, again: boolean): string {
  const [move, moves] = [
    Math.max(1, Math.ceil(index / 2)),
    Math.max(1, Math.ceil((positions - 1) / 2)),
  ];
  return again ? `Looking again at move ${move}` : `Looking at move ${move} of ${moves}`;
}

/** 'After 14… Qxb2' or 'The starting position' */
export function sayPosition(game: Game, index: number): string {
  const move = game.moves[index - 1];
  return move ? `After ${numberOf(move)} ${move.san}` : 'The starting position';
}

/** '14… Qxb2' */
export const sayMove = (move: GameMove): string => `${numberOf(move)} ${move.san}`;

/** Who wrote the words of a moment, in one sentence. `isSaved`: a famous game that brings its lesson along. */
export function sayWhoWrote(
  by: 'coach' | 'engine',
  isSaved: boolean,
  coach: CoachState,
  note: string,
): string {
  if (isSaved && by === 'coach')
    return 'The AI coach wrote these words when the example was saved, and the code checked every sentence. No AI runs now.';
  if (coach === 'writing')
    return 'These words come from the code. The coach is still writing, and its words will take their place.';
  if (coach === 'off' && note) return `${note} These words come from the code.`;
  if (by === 'engine') return 'The code wrote these words from the lines of the engine.';
  return 'The AI coach wrote these words, and the code checked every sentence.';
}
