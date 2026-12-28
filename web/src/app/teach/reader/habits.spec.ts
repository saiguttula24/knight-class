import type { PastChance, Pattern, ReadGame } from '../contract';
import { chooseGoal, habitsOf } from './habits';

const chance = (pattern: Pattern, wasSeen: boolean): PastChance => ({
  pattern,
  wasSeen,
  ply: 21,
  fen: '',
  best: 'd5e7',
  played: 'd5b6',
});
const read = (...chances: PastChance[]) => ({ chances }) as ReadGame;
const habit = (pattern: Pattern, chances: number, seen: number) => ({ pattern, chances, seen });
const nothing = { last: () => undefined };

describe('the habits of a pupil', () => {
  it('counts for every pattern how many chances there were and how many were seen', () => {
    const reads = [
      read(chance('fork', true), chance('pin', false)),
      read(),
      read(chance('fork', false)),
    ];
    expect(habitsOf(reads)).toEqual([
      habit('fork', 2, 1),
      habit('pin', 1, 0),
      habit('discovered-attack', 0, 0),
    ]);
  });
});

describe('the goal of the next game', () => {
  it('is the pattern that is overlooked most often', () => {
    const goal = chooseGoal(
      [habit('fork', 6, 5), habit('pin', 5, 1), habit('discovered-attack', 2, 1)],
      nothing,
    );
    expect(goal).toBe('pin');
  });

  it('does not trust a single chance more than many', () => {
    expect(chooseGoal([habit('pin', 1, 0), habit('fork', 9, 3)], nothing)).toBe('fork');
  });

  it('is the fork for somebody about whom nothing is known', () => {
    expect(chooseGoal(habitsOf([]), nothing)).toBe('fork');
  });

  it('prefers a pattern that nobody knows anything about to one that is always seen', () => {
    expect(chooseGoal([habit('fork', 6, 6), habit('pin', 0, 0)], nothing)).toBe('pin');
  });

  it('lets a pattern rest for two games after the pupil has seen it', () => {
    const habits = [habit('fork', 6, 3), habit('pin', 3, 1)];
    const goalAfter = (wasSeen: boolean, gamesAgo: number) =>
      chooseGoal(habits, {
        last: (pattern) => (pattern === 'fork' ? { wasSeen, gamesAgo } : undefined),
      });
    expect(goalAfter(true, 0)).toBe('pin');
    expect(goalAfter(true, 1)).toBe('pin');
    expect(goalAfter(true, 2)).toBe('fork');
    expect(goalAfter(false, 0)).toBe('fork');
  });
});
