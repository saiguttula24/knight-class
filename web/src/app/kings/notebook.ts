import { signal } from '@angular/core';
import { NOTHING, read, write, type Memory } from './memory';

const KEY = 'knight-class';

/** Keeps the memory in the browser. If that is forbidden or full, everything works as long as the page is open. */
export class Notebook {
  private readonly current = signal(NOTHING);
  readonly memory = this.current.asReadonly();
  /** What we have read or written last */
  private known: string | null = null;
  /** False if the last attempt to write failed. What the browser has is older than what we have then. */
  private isWritten = true;

  constructor() {
    this.look();
  }

  /** Looks into the browser again, because another tab can have written something in the meantime. */
  look(): Memory {
    const stored = attempt(() => localStorage.getItem(KEY), this.known);
    if (this.isWritten && stored !== this.known) {
      this.known = stored;
      this.current.set(read(stored));
    }
    return this.current();
  }

  change(update: (memory: Memory) => Memory): void {
    const before = this.look();
    const memory = update(before);
    if (memory === before) return;
    const written = write(memory);
    this.current.set(memory);
    this.isWritten = attempt(() => {
      localStorage.setItem(KEY, written);
      this.known = written;
      return true;
    }, false);
  }

  /** Everything, also what other parts of the page have written */
  forget(): void {
    this.current.set(NOTHING);
    this.known = null;
    this.isWritten = true;
    attempt(() => localStorage.clear(), undefined);
  }
}

/** Browsers throw if the storage is full, and some do so at every access. */
function attempt<T>(access: () => T, otherwise: T): T {
  try {
    return access();
  } catch {
    return otherwise;
  }
}
