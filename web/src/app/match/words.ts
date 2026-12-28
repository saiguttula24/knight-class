import { other } from '../../../../api/src/chess/board';
import { NAME } from '../../../../api/src/chess/words';
import type { Color } from '../../../../api/src/contract';
import type { MatchState } from '../rescue/match';
import type { Fallen } from './playing';

/** What stands above the board */
export function matchHeadline({ result, ending }: MatchState): { title: string; line: string } {
  if (!result) return { title: 'Play a game here.', line: 'If you lose it, you can win it back.' };
  if (ending === 'mate') return { title: 'Checkmate.', line: '' };
  if (result === 'drawn') return { title: 'A draw.', line: '' };
  return { title: result === 'won' ? 'The computer gives up.' : 'You gave up.', line: '' };
}

/** One sentence about the game on the board */
export function sayMatch(
  { phase, result, moves, problem }: MatchState,
  side: Color,
  fallen?: Fallen,
): string {
  if (problem) return problem;
  if (phase === 'answering') return `${NAME[other(side)]} thinks.`;
  if (phase === 'your-move') return sayTurn(moves);
  if (result === 'won') return 'You won.';
  if (result === 'drawn') return 'Both kings are still standing.';
  if (fallen?.state === 'nothing')
    return 'Your king fell, and there was no good moment to win this game back.';
  return fallen?.state === 'ready'
    ? 'Your king fell. Now win the game back.'
    : 'Your king fell. Looking for the moment that lost this game.';
}

function sayTurn({ length }: string[]): string {
  if (length > 1) return 'Your move.';
  return length === 1 ? 'White has begun. Your move.' : 'Make a move, and the game begins.';
}
