import type { Example, ExampleWithLesson } from '../../../../api/src/contract';
import { games } from '../../../../api/src/recorded/games';
import first from '../../../../api/src/recorded/knight-forks.json';

type Recording = Pick<ExampleWithLesson, 'evaluations' | 'lesson'>;

/**
 * The game on the board of the start page comes with the page, so the first screen needs no server.
 * The files of the others arrive when somebody opens or points at them.
 */
const files: Record<string, () => Promise<unknown>> = {
  'knight-forks': async () => first,
  'opera-1858': async () => (await import('../../../../api/src/recorded/opera-1858.json')).default,
  'vienna-1910': async () => (await import('../../../../api/src/recorded/vienna-1910.json')).default,
  'deep-blue-1997': async () => (await import('../../../../api/src/recorded/deep-blue-1997.json')).default,
};

// TypeScript reads "side": "white" in a JSON file as any text, hence the detour.
const join = (game: Example, file: unknown): ExampleWithLesson => ({ ...game, ...(file as Recording) });

export const examples: Example[] = games;
export const firstExample = join(games[0], first);

/** The game with its saved lesson, or nothing if no example has this id */
export async function loadExample(id: string): Promise<ExampleWithLesson | undefined> {
  const game = games.find((example) => example.id === id);
  const file = files[id];
  return game && file && join(game, await file());
}
