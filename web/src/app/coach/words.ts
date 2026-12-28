import type { Lesson, Status } from '../../../../api/src/contract';

/** Why the words come from the code and not from the AI. Undefined if the coach can write. */
export function sayWhyNoCoach(status: Status | undefined, plies: number): string | undefined {
  if (!status) return 'The coach cannot be reached right now.';
  if (!status.available) return 'The AI coach has used up its free amount for today.';
  if (status.left.lessons <= 0) return 'You have used your lessons from the coach for today.';
  if (plies > 300) return 'This game is too long for the coach.';
  return undefined;
}

export function sayWhyNoQuestions(status: Status | undefined): string | undefined {
  if (!status) return 'Questions need the AI coach, and it cannot be reached right now.';
  if (!status.available)
    return 'Questions need the AI coach, and it has used up its free amount for today.';
  if (status.left.questions <= 0)
    return 'You have asked all your questions for today. Come back tomorrow for more.';
  return undefined;
}

/** The honest line under the words of the coach: how many of its sentences the check threw out */
export function sayCheck({ removed }: Pick<Lesson, 'removed'>): string {
  const count = removed.length;
  const out =
    count === 0
      ? 'none of them had to go'
      : count === 1
        ? 'one of them was wrong and had to go'
        : `${count} of them were wrong and had to go`;
  return `The AI coach wrote this. Our code checked every sentence with the chess engine, and ${out}.`;
}
