import { MongoClient, type Collection } from 'mongodb';
import type { Store } from './store';

interface Counter {
  _id: string;
  count: number;
  expiresAt: Date;
}

/** Loads something once and keeps it. A failed attempt is forgotten, so the next request tries again. */
export function remember<T>(load: () => Promise<T>): () => Promise<T> {
  let result: Promise<T> | undefined;
  return () => (result ??= load().catch((error: unknown) => {
    result = undefined;
    throw error;
  }));
}

/** Hosts often give an address without a database name, and MongoDB would then call the database "test". */
export const getDatabaseName = (uri: string) => (/^mongodb(?:\+srv)?:\/\/[^/]+\/[^?]/.test(uri) ? undefined : 'KnightClass');

export function createMongoStore(uri: string): Store {
  // All requests share one connection. Once connected, the driver recovers from a lost one by itself.
  const connect = remember(async () => {
    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000, maxPoolSize: 5 });
    try {
      await client.connect();
      const counters: Collection<Counter> = client.db(getDatabaseName(uri)).collection('Counters');
      // MongoDB removes by itself what has expired
      await counters.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
      return counters;
    } catch (error) {
      await client.close().catch(() => {});
      throw error;
    }
  });

  return {
    async add(counter, amount, expiresAt) {
      const counters = await connect();
      const result = await counters.findOneAndUpdate({ _id: counter }, { $inc: { count: amount }, $setOnInsert: { expiresAt } }, { upsert: true, returnDocument: 'after' });
      return result?.count ?? amount;
    },
    async read(counter) {
      const counters = await connect();
      return (await counters.findOne({ _id: counter }))?.count ?? 0;
    },
  };
}
