import type { KeptKing } from './memory';
import { keptKing } from './samples';
import { arrange, pickNext } from './shelf';

const DAY = 86_400_000;
const NOW = new Date(2026, 11, 27, 20).getTime();

/** A king from a game that was played so many days ago */
const king = (daysAgo: number, changes: Partial<KeptKing> = {}): KeptKing =>
  keptKing(`${daysAgo}`, { date: NOW - daysAgo * DAY, ...changes });
const up = { wonBackAt: 1, ending: 'mate', wobblesAt: NOW + 9 * DAY } as const;
/** It should have been looked at so many days ago. */
const due = (days: number) => ({ ...up, wobblesAt: NOW - days * DAY });
const open = { point: { ...king(1).point!, kind: 'open', chanceBefore: 55 } } as const;
const waiting = { look: 'waiting', point: undefined, topic: undefined } as const;
const shelfOf = (...kings: KeptKing[]) => arrange(kings, new Set(), NOW);

describe('the shelf', () => {
  it('begins with the newest game', () => {
    const shelf = shelfOf(king(3), king(1), king(2));
    expect(shelf.map(({ game }) => game.id)).toEqual(['1', '2', '3']);
  });

  it('says how every king stands', () => {
    const firm = { ...up, wobblesAt: undefined, remembered: 4 };
    const shelf = shelfOf(king(1), king(2, up), king(3, due(1)), king(4, firm));
    expect(shelf.map(({ standing }) => standing)).toEqual(['down', 'up', 'wobbling', 'firm']);
  });

  it('marks the kings that were not here when the page was opened', () => {
    const shelf = arrange([king(1), king(2)], new Set(['2']), NOW);
    expect(shelf.map(({ isNew }) => isNew)).toEqual([true, false]);
  });
});

describe('the king that comes next', () => {
  const next = (...kings: KeptKing[]) => pickNext(shelfOf(...kings))?.game.id;

  it('is the one that has wobbled for the longest time', () => {
    expect(next(king(1), king(2, due(1)), king(3, due(2)))).toBe('3');
  });

  it('is then the newest one that was winning, and then the newest one', () => {
    expect(next(king(1, open), king(2), king(3), king(4, up))).toBe('2');
    expect(next(king(1, open), king(2, open), king(4, up))).toBe('1');
  });

  it('can always be played', () => {
    expect(next(king(1, waiting), king(2, open))).toBe('2');
    expect(next(king(1, waiting), king(4, up))).toBeUndefined();
  });
});
