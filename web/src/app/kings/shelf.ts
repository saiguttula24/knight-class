import { WINNING, type TurningPoint } from '../rescue/turning-point';
import { newestFirst } from './arrivals';
import type { ShelfKing, Standing } from './king';
import type { KeptKing } from './memory';
import { unpack, type PackedPoint } from './pack';
import { findWobbling } from './wobbling';

/** The kings as the page shows them, the newest first. `early` were here already when the page was opened. */
export function arrange(kings: KeptKing[], early: ReadonlySet<string>, now: number): ShelfKing[] {
  const wobbling = new Set(findWobbling(kings, now));
  const standingOf = (king: KeptKing): Standing => {
    if (!king.wonBackAt) return 'down';
    if (!king.wobblesAt) return 'firm';
    return wobbling.has(king) ? 'wobbling' : 'up';
  };
  return newestFirst(kings).map((king) => ({
    ...king,
    point: king.point && pointOf(king.point),
    standing: standingOf(king),
    isNew: !early.has(king.game.id),
  }));
}

const points = new WeakMap<PackedPoint, TurningPoint>();

/** Always the same object, so facts and words are written only once. */
export function pointOf(packed: PackedPoint): TurningPoint {
  const point = points.get(packed) ?? unpack(packed);
  points.set(packed, point);
  return point;
}

/** The king that has wobbled for the longest time, then the newest one that was winning, and then the newest one */
export function pickNext(shelf: ShelfKing[]): ShelfKing | undefined {
  const wobbling = shelf.filter(({ standing }) => standing === 'wobbling');
  const [first] = wobbling.sort((a, b) => a.wobblesAt! - b.wobblesAt!);
  const fallen = shelf.filter(({ standing, look }) => standing === 'down' && look === 'ready');
  return first ?? fallen.find(({ point }) => point!.chanceBefore >= WINNING) ?? fallen[0];
}
