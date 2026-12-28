import type { PlayedGame } from '../../games/game';

/** A game as the script api/scripts/teach/practice.ts writes it. The moves are UCI, with a space between them. */
export type PackedGame = Pick<PlayedGame, 'side' | 'result' | 'ending'> & { moves: string };

/** Twelve games of a simulated beginner, for people without an account. The script says how they were played and chosen. */
export async function practiceGames(): Promise<PlayedGame[]> {
  const { default: games } = await import('./practice-games.json').catch(() => {
    throw new Error('The practice games could not be loaded. Check your connection and try again.');
  });
  return (games as PackedGame[]).map(({ moves, ...game }, index) => ({
    ...game,
    id: `ours:practice-${index + 1}`,
    from: 'ours',
    opponent: 'Computer',
    moves: moves.split(' '),
  }));
}
