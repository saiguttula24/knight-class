import { computed, signal } from '@angular/core';
import type { NoteScore, Pattern, Pupil, SealedNote } from '../contract';
import { PATTERNS } from './habits';

const KEY = 'knight-class-notes';
const PUPILS: readonly Pupil[] = ['you', 'practice'];

/** A note that was opened, and what the pupil did */
interface Entry {
  /** Every seal is different, so it is the name of the note. */
  seal: string;
  pupil: Pupil;
  pattern: Pattern;
  willSee: boolean;
  wasSeen: boolean;
}

/**
 * Which notes about one pupil were right, on this device. If the browser forbids to keep them, they last as long as the
 * page is open. The practice player begins anew every time, because whoever shows the page to somebody wants to begin at
 * the beginning.
 */
export class NoteBook {
  private readonly entries = signal<Entry[]>([]);
  private readonly mine = computed(() =>
    this.entries().filter(({ pupil }) => pupil === this.pupil),
  );
  readonly score = computed<NoteScore>(() => {
    const right = this.mine().filter(({ willSee, wasSeen }) => willSee === wasSeen).length;
    return { right, wrong: this.mine().length - right };
  });
  /** False if the last attempt to write failed. Then this page knows more than the browser. */
  private isWritten = true;

  private readonly isKept: boolean;

  constructor(private readonly pupil: Pupil) {
    this.isKept = pupil !== 'practice';
    this.look();
  }

  /** Counts every note only once, however often it is opened. */
  add({ note, seal }: SealedNote, wasSeen: boolean): void {
    this.look();
    if (this.entries().some((entry) => entry.seal === seal)) return;
    const { pupil, pattern, willSee } = note;
    this.entries.update((entries) => [...entries, { seal, pupil, pattern, willSee, wasSeen }]);
    if (!this.isKept) return;
    this.isWritten = attempt(() => {
      localStorage.setItem(KEY, JSON.stringify(this.entries()));
      return true;
    }, false);
  }

  /** The last lesson game about this pattern, and how many games came after it */
  last(pattern: Pattern): { wasSeen: boolean; gamesAgo: number } | undefined {
    const games = [...this.mine()].reverse();
    const gamesAgo = games.findIndex((entry) => entry.pattern === pattern);
    return gamesAgo < 0 ? undefined : { wasSeen: games[gamesAgo].wasSeen, gamesAgo };
  }

  /** Another tab can have written something in the meantime. */
  private look(): void {
    if (this.isKept && this.isWritten) this.entries.update((known) => attempt(read, known));
  }
}

/** Whatever is broken stays out. */
function read(): Entry[] {
  const text = localStorage.getItem(KEY);
  const stored: unknown = attempt(() => JSON.parse(text ?? '[]'), []);
  return Array.isArray(stored) ? stored.filter(isEntry) : [];
}

function isEntry(value: unknown): value is Entry {
  if (typeof value !== 'object' || value === null) return false;
  const { seal, pupil, pattern, willSee, wasSeen } = value as Record<keyof Entry, unknown>;
  return (
    typeof seal === 'string' &&
    PUPILS.some((known) => known === pupil) &&
    PATTERNS.some((known) => known === pattern) &&
    typeof willSee === 'boolean' &&
    typeof wasSeen === 'boolean'
  );
}

/** Browsers throw if the storage is full, and some do so at every access. */
function attempt<T>(access: () => T, otherwise: T): T {
  try {
    return access();
  } catch {
    return otherwise;
  }
}
