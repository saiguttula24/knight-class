import type { Color } from '../../../../api/src/contract';
import { LEVELS, type Level } from './levels';

const KEY = 'unfinished-match';

export interface Unfinished {
  level: Level;
  side: Color;
  moves: string[];
}

/** A phone can throw the page away while somebody answers a call. The tab still knows the game afterwards. */
export function keepMatch(match?: Unfinished): void {
  try {
    if (match) sessionStorage.setItem(KEY, JSON.stringify(match));
    else sessionStorage.removeItem(KEY);
  } catch {
    // Without a memory, the game lives as long as the page.
  }
}

export function findMatch(): Unfinished | undefined {
  try {
    const match: Unfinished | null = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    return LEVELS.some(({ level }) => level === match?.level) ? match! : undefined;
  } catch {
    return undefined;
  }
}
