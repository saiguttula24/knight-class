import type { ShelfKing } from '../kings/king';
import { pickNext } from '../kings/shelf';
import type { Task } from './task';

/** What the page offers now */
export type Offer =
  { kind: 'king'; king: ShelfKing } | { kind: 'day' | 'famous'; task: Task } | { kind: 'match' };

/**
 * The visitor's own kings come first. Without one, there is the king of the day, then the famous ones, and a game here
 * is always possible. `day` and `famous` are undefined if they could not be loaded. The game `besides` is left out.
 */
export function offerNext(
  shelf: ShelfKing[],
  day?: Task,
  famous: Task[] = [],
  besides?: string,
): Offer {
  const others = shelf.filter(({ game }) => game.id !== besides);
  const king = pickNext(others) ?? others.find(({ look }) => look === 'waiting');
  if (king) return { kind: 'king', king };
  const isFallen = ({ game }: Task) =>
    game.id !== besides && !shelf.some((one) => one.game.id === game.id && one.wonBackAt);
  if (day && isFallen(day)) return { kind: 'day', task: day };
  const task = famous.find(isFallen);
  return task ? { kind: 'famous', task } : { kind: 'match' };
}

/**
 * The king on the board of the first page. It does not change under the eyes of the visitor, with one exception:
 * somebody who comes back after a lost game wants to see that one, as long as nothing has been touched.
 */
export function stayOrChange(
  current: ShelfKing | undefined,
  offered: ShelfKing | undefined,
  shelf: ShelfKing[],
  isTouched: boolean,
): ShelfKing | undefined {
  const now = shelf.find(({ game }) => game.id === current?.game.id);
  if (!now || now.standing === 'up' || now.standing === 'firm') return offered;
  const arrival = shelf.find(({ isNew, standing }) => isNew && standing === 'down');
  const isWelcome = !isTouched && !now.isNew && now.standing === 'down';
  return isWelcome && arrival ? arrival : now;
}

/** '2026-12-27' where the visitor is */
export function dayOf(time: number): string {
  const date = new Date(time);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');
}
