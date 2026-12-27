import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp, type Services } from '../../src/app';
import type { CoachEvent } from '../../src/contract';
import { createMemoryStore } from '../../src/store/memory-store';
import { playMode, pretendEngine } from './models';
import { missedFork, pinnedPawn } from './scenes';

export const listen = (server: { listen: (port: number, done: () => void) => Server }) => new Promise<{ url: string; server: Server }>((resolve) => {
  const started = server.listen(0, () => resolve({ url: `http://127.0.0.1:${(started.address() as AddressInfo).port}`, server: started }));
});

const { move: fork } = missedFork.facts, { move: pawn } = pinnedPawn.facts;
/** Knows what the lessons of these tests are about */
export const engineOfTests = pretendEngine({
  [fork.before]: { score: { cp: 664 }, line: ['d5e7', 'g8h7', 'e7g6', 'f7g6'], depth: 16 }, [fork.after]: { score: { cp: -1 }, line: ['a7b6', 'c4d5'], depth: 16 },
  [pawn.before]: { score: { cp: 10 }, line: ['f1e1', 'a5c6'], depth: 16 }, [pawn.after]: { score: { cp: -178 }, line: ['g4h3', 'f3e1', 'h3g4'], depth: 16 },
});

/** The API with an engine and an AI that only pretend, on a free port */
export async function startApi(changes: Partial<Services> = {}) {
  const store = createMemoryStore();
  const { url, server } = await listen(createApp({
    engine: engineOfTests, store, isModelAvailable: () => true, createModel: () => playMode('good').askModel, now: () => new Date(), ...changes,
  }));
  return {
    url, store: changes.store ?? store,
    close: () => new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    }),
  };
}

export const readEvents = async (response: Response): Promise<CoachEvent[]> => (await response.text()).trim().split('\n').map((line) => JSON.parse(line) as CoachEvent);
