import { readGame } from '../chess';
import type { Evaluation, Example, ExampleWithLesson } from '../contract';
import deepBlue from './deep-blue-1997.json';
import { games } from './games';
import knightForks from './knight-forks.json';
import opera from './opera-1858.json';
import vienna from './vienna-1910.json';

/** What scripts/record.ts and the graded runs write into the JSON files */
export type Recording = Pick<ExampleWithLesson, 'evaluations' | 'lesson'>;

// TypeScript reads "side": "white" in a JSON file as any text. The tests make sure that the files fit.
const recordings = { 'knight-forks': knightForks, 'opera-1858': opera, 'vienna-1910': vienna, 'deep-blue-1997': deepBlue } as unknown as Record<string, Recording>;

export const getExamples = (): Example[] => games;

export function getExample(id: string): ExampleWithLesson | undefined {
  const game = games.find((example) => example.id === id), recording = recordings[id];
  return game && recording && { ...game, ...recording };
}

/** The positions of the examples. A question about one of them gets the evaluation that its lesson shows. */
export const getStudiedPositions = (): [fen: string, evaluation: Evaluation][] => games.flatMap(({ id, pgn }) => {
  const { moves } = readGame(pgn), { evaluations = [] } = recordings[id] ?? {};
  return moves.flatMap(({ before }, index): [string, Evaluation][] => (evaluations[index] ? [[before, evaluations[index]]] : []));
});
