import type { Line, MomentFacts } from '../../../../api/src/contract';

/** best: the engine's move. good: nearly as good. game: the move of the game again. wrong: loses more. */
export type Verdict = 'best' | 'good' | 'game' | 'wrong';

export interface Try {
  uci: string;
  verdict: Verdict;
  /** The pupil's move and what follows */
  line: Line;
}

/**
 * Where the pupil stands in one moment. question: thinking. checking: the engine looks at the try.
 * tried: the try did not work and the answer of the opponent is on the board. answer: the explanation is open.
 */
export interface Progress {
  step: 'question' | 'checking' | 'tried' | 'answer';
  tries: Try[];
  /** The move the engine is looking at */
  checking?: string;
  /** How the answer came up. Undefined as long as it is hidden. */
  solved?: 'found' | 'shown';
}

export const fresh = (): Progress => ({ step: 'question', tries: [] });

export const isUntouched = (progress: Progress): boolean =>
  progress.step === 'question' && progress.tries.length === 0;

/** What is known about a try before the engine is asked */
export function knownTry(facts: MomentFacts, uci: string): Try | undefined {
  if (uci === facts.better.moves[0]?.uci) return { uci, verdict: 'best', line: facts.better };
  if (uci === facts.move.uci) return { uci, verdict: 'game', line: facts.played };
  return undefined;
}

export const startCheck = (progress: Progress, uci: string): Progress => ({
  ...progress,
  step: 'checking',
  checking: uci,
});

export function addTry(progress: Progress, tried: Try): Progress {
  const tries = [...progress.tries, tried];
  const found = tried.verdict === 'best' || tried.verdict === 'good';
  return found ? { step: 'answer', tries, solved: 'found' } : { step: 'tried', tries };
}

/** The engine did not answer: the pupil gets the position back and loses nothing */
export const dropCheck = (progress: Progress): Progress => ({
  step: 'question',
  tries: progress.tries,
});

export const tryAgain = (progress: Progress): Progress => ({
  step: 'question',
  tries: progress.tries,
});

export const showAnswer = (progress: Progress): Progress => ({
  step: 'answer',
  tries: progress.tries,
  solved: 'shown',
});

export const lastTry = (progress: Progress): Try | undefined => progress.tries.at(-1);

export const wrongTries = (progress: Progress): number =>
  progress.tries.filter(({ verdict }) => verdict === 'wrong' || verdict === 'game').length;
