import type { Evaluation } from '../../../../api/src/contract';
import { Engine } from './engine';
import { SharedEngine } from './shared-engine';

type Look = Engine['evaluate'];

const even: Evaluation = { score: { cp: 0 }, line: ['e2e4'], depth: 10 };
const depths = { depth: 10, time: 60 };

describe('one engine for the whole page', () => {
  let engine: SharedEngine;
  /** Positions that the engine is looking at, each with a way to answer */
  let open: Map<string, () => void>;
  /** Every position that somebody asked for */
  let asked: string[];

  beforeEach(() => {
    engine = new SharedEngine();
    open = new Map();
    asked = [];
    vi.spyOn(Engine.prototype, 'compare').mockImplementation((fen, { signal }) => {
      asked.push(fen);
      return new Promise((resolve, reject) => {
        open.set(fen, () => resolve([even]));
        signal?.addEventListener('abort', () => {
          open.delete(fen);
          reject(signal.reason);
        });
      });
    });
  });
  afterEach(() => vi.restoreAllMocks());

  const answer = async (fen: string) => {
    await vi.waitFor(() => expect(open.has(fen)).toBe(true));
    open.get(fen)!();
    open.delete(fen);
  };
  const twoLooks = async (look: Look, signal: AbortSignal) => {
    const first = await look('game 1', { ...depths, signal });
    return [first, await look('game 2', { ...depths, signal })];
  };

  it('works in the background as long as nobody asks', async () => {
    const task = engine.inBackground(twoLooks, new AbortController().signal);
    await answer('game 1');
    await answer('game 2');
    expect(await task).toEqual([even, even]);
  });

  it('stops the background at once if a rescue asks, and goes on when all answers are there', async () => {
    const task = engine.inBackground(twoLooks, new AbortController().signal);
    await answer('game 1');
    await vi.waitFor(() => expect(asked).toEqual(['game 1', 'game 2']));
    const rescue = engine.evaluate('rescue', depths);
    const second = engine.evaluate('rescue again', depths);
    await answer('rescue');
    expect(await rescue).toEqual(even);
    expect(asked.slice(2)).toEqual(['rescue', 'rescue again']);

    await answer('rescue again');
    await second;
    await answer('game 2');
    expect(await task).toEqual([even, even]);
    // What it had found out before is not asked again.
    expect(asked.slice(4)).toEqual(['game 2']);
  });

  it('goes on in the background if a question of the rescue fails', async () => {
    const cancel = new AbortController();
    const rescue = engine.evaluate('rescue', { ...depths, signal: cancel.signal });
    const task = engine.inBackground(twoLooks, new AbortController().signal);
    cancel.abort();
    await expect(rescue).rejects.toThrow(/abort/i);
    await answer('game 1');
    await answer('game 2');
    expect(await task).toHaveLength(2);
  });

  it('gives a task up if nobody needs it any more', async () => {
    const cancel = new AbortController();
    const task = engine.inBackground(twoLooks, cancel.signal);
    await vi.waitFor(() => expect(asked).toEqual(['game 1']));
    cancel.abort();
    await expect(task).rejects.toThrow(/abort/i);
    expect(asked).toEqual(['game 1']);
  });

  it('hands on a mistake of the task', async () => {
    const broken = () => Promise.reject(new Error('This game cannot be read'));
    const task = engine.inBackground(broken, new AbortController().signal);
    await expect(task).rejects.toThrow('This game cannot be read');
  });
});
