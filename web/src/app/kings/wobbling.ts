import type { King } from './king';
import type { KeptKing } from './memory';

// The best time to ask for something again is just before it would be forgotten. Every time that it is still there, the
// next pause can be longer.

/** Days until a king wobbles: after the win, and then after every time that the key move was found again */
const PAUSES = [1, 3, 7, 21];
/** Whoever comes back after a month finds three kings that wobble, and not thirty. */
const MOST_A_DAY = 3;

/** Midnight at the beginning of a day in the calendar of the visitor. Counting hours would go wrong when the clocks change. */
export function startOfDay(now: number, later = 0): number {
  const date = new Date(now);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + later).getTime();
}

export function winBack(king: KeptKing, ending: King['ending'], now: number): KeptKing {
  if (king.wonBackAt) return { ...king, ending };
  return { ...king, ending, wonBackAt: now, wobblesAt: startOfDay(now, PAUSES[0]) };
}

/** After the last pause there is no next one, and the king stands firm. */
export function recall(king: KeptKing, isRight: boolean, now: number): KeptKing {
  // It can have been answered in another tab a moment ago.
  if (!isDue(king, now)) return king;
  if (!isRight) return { ...king, recalledAt: now, wobblesAt: startOfDay(now, 1) };
  const remembered = king.remembered + 1;
  const pause = PAUSES[remembered];
  return { ...king, remembered, recalledAt: now, wobblesAt: pause && startOfDay(now, pause) };
}

/** The kings that wobble now, the one that has waited longest first */
export function findWobbling(kings: KeptKing[], now: number): KeptKing[] {
  const today = startOfDay(now);
  const asked = kings.filter(({ recalledAt = 0 }) => recalledAt >= today).length;
  return kings
    .filter((king) => isDue(king, now))
    .sort((a, b) => a.wobblesAt! - b.wobblesAt! || a.wonBackAt! - b.wonBackAt!)
    .slice(0, Math.max(0, MOST_A_DAY - asked));
}

const isDue = ({ point, wobblesAt = Infinity }: KeptKing, now: number): boolean =>
  point !== undefined && wobblesAt <= now;
