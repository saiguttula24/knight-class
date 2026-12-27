import type { Store } from './store';

/** For development and tests. Everything is gone when the process ends. */
export function createMemoryStore(now: () => Date = () => new Date()): Store {
  const counters = new Map<string, { count: number; expiresAt: Date }>();

  const removeExpired = () => {
    const time = now();
    for (const [key, { expiresAt }] of counters) if (expiresAt <= time) counters.delete(key);
  };

  return {
    async add(counter, amount, expiresAt) {
      removeExpired();
      const known = counters.get(counter), count = (known?.count ?? 0) + amount;
      counters.set(counter, { count, expiresAt: known?.expiresAt ?? expiresAt });
      return count;
    },
    async read(counter) {
      removeExpired();
      return counters.get(counter)?.count ?? 0;
    },
  };
}
