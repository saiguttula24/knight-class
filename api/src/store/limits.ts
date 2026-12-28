import { createHmac, randomBytes } from 'node:crypto';
import type { Status } from '../contract';
import type { Store } from './store';

export type Left = Status['left'];
export type Kind = keyof Left;

export const PER_DAY: Left = { lessons: 6, questions: 10 };
/** Cloudflare gives 10,000 free units a day to the whole account. A lesson about three moves uses about 80, so most is left to other projects. */
const UNITS_PER_DAY = 1500;

export interface Limits {
  /** What this visitor can still ask for today */
  getLeft(address: string): Promise<Left>;
  /** Counts a lesson or a question. Returns how many are left after it, or undefined if there was none left. */
  take(kind: Kind, address: string): Promise<number | undefined>;
  /** For a run that failed, which is not the visitor's fault */
  giveBack(kind: Kind, address: string): Promise<void>;
  /** Whether all visitors together have used the share of this project for today */
  isUsedUp(): Promise<boolean>;
  addUnits(units: number): Promise<void>;
  /** Cloudflare says that its free amount is gone, so nobody has to try again before midnight. */
  setUsedUp(): Promise<void>;
}

function getUnitsPerDay(): number {
  const wanted = process.env.AI_UNITS_PER_DAY?.trim();
  return wanted && Number(wanted) >= 0 ? Number(wanted) : UNITS_PER_DAY;
}

/** The day ends at midnight UTC, when Cloudflare's free amount starts again. */
export function createLimits(store: Store, now: () => Date = () => new Date()): Limits {
  // Addresses are only stored scrambled with a secret that is not in the database. All servers of this project share it.
  const secret = process.env.CLOUDFLARE_API_TOKEN || process.env.MONGODB_URI || randomBytes(32).toString('hex');

  const getDay = () => now().toISOString().slice(0, 10);
  const getMidnight = () => {
    const midnight = new Date(now());
    midnight.setUTCHours(24, 0, 0, 0);
    return midnight;
  };
  const getKey = (kind: Kind, address: string) => `${kind} ${createHmac('sha256', secret).update(`${getDay()} ${address}`).digest('hex')}`;
  const getUnitsKey = () => `units ${getDay()}`;
  const countLeft = async (kind: Kind, address: string) => Math.max(PER_DAY[kind] - (await store.read(getKey(kind, address))), 0);
  const giveBack = async (kind: Kind, address: string) => void (await store.add(getKey(kind, address), -1, getMidnight()));

  return {
    async getLeft(address) {
      const [lessons, questions] = await Promise.all([countLeft('lessons', address), countLeft('questions', address)]);
      return { lessons, questions };
    },
    async take(kind, address) {
      const count = await store.add(getKey(kind, address), 1, getMidnight());
      if (count <= PER_DAY[kind]) return PER_DAY[kind] - count;
      await giveBack(kind, address);
      return undefined;
    },
    giveBack,
    isUsedUp: async () => (await store.read(getUnitsKey())) >= getUnitsPerDay(),
    addUnits: async (units) => void (units > 0 && (await store.add(getUnitsKey(), units, getMidnight()))),
    setUsedUp: async () => void (await store.add(getUnitsKey(), getUnitsPerDay(), getMidnight())),
  };
}
