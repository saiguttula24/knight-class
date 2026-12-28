import type { Habit, Pattern, ReadGame } from '../contract';
import type { NoteBook } from './note-book';

/** The first one is the goal for a pupil about whom nothing is known, because forks are the most common of the three. */
export const PATTERNS: readonly Pattern[] = ['fork', 'pin', 'discovered-attack'];

/** A pattern that the pupil saw in one of the last lesson games counts only so much, for so many games. */
const REST = { share: 0.1, games: 2 };

/** One entry for every pattern, also if there was no chance for it */
export const habitsOf = (reads: ReadGame[]): Habit[] =>
  PATTERNS.map((pattern) => {
    const chances = reads
      .flatMap((read) => read.chances)
      .filter((chance) => chance.pattern === pattern);
    const seen = chances.filter(({ wasSeen }) => wasSeen).length;
    return { pattern, chances: chances.length, seen };
  });

/** What the next game is about: the pattern that costs the pupil the most, unless it went well just now */
export function chooseGoal(habits: Habit[], book: Pick<NoteBook, 'last'>): Pattern {
  const weights = habits.map((habit) => {
    const last = book.last(habit.pattern);
    const isResting = last?.wasSeen && last.gamesAgo < REST.games;
    return { ...habit, weight: importanceOf(habit) * (isResting ? REST.share : 1) };
  });
  return weights.reduce((one, two) => (two.weight > one.weight ? two : one)).pattern;
}

/**
 * How often the pupil overlooks it, times the share that is overlooked. To be careful with small numbers, one more chance
 * that was seen and one more that was overlooked are added. So 1 of 1 says less than 5 of 6, and an unknown pattern is
 * worth more than one that the pupil always sees.
 */
function importanceOf({ chances, seen }: Habit): number {
  const overlooked = chances - seen + 1;
  return overlooked * (overlooked / (chances + 2));
}
