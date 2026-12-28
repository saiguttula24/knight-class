import { Engine, EngineError } from './engine';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';

/** Speaks like the real worker. A search ends when the test says so, or with 'stop'. */
class FakeWorker {
  onmessage: ((event: { data: string }) => void) | null = null;
  onerror: ((event: { message: string; preventDefault(): void }) => void) | null = null;
  readonly heard: string[] = [];
  isTerminated = false;

  postMessage(command: string): void {
    this.heard.push(command);
    if (command === 'stop') this.finish(1);
  }
  finish(cp: number): void {
    this.say(1, cp, 'e2e4 e7e5');
    this.onmessage?.({ data: 'bestmove e2e4 ponder e7e5' });
  }
  /** What the engine thinks of the best move, the second best and so on */
  say(rank: number, cp: number, line: string): void {
    this.onmessage?.({
      data: `info depth 12 seldepth 16 multipv ${rank} score cp ${cp} nodes 12466 nps 593619 hashfull 3 time 21 pv ${line}`,
    });
  }
  crash(): void {
    this.onerror?.({ message: 'RuntimeError: unreachable', preventDefault: () => {} });
  }
  terminate(): void {
    this.isTerminated = true;
  }
}

/** Lets everything run that waits for a promise. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

function setUp() {
  const workers: FakeWorker[] = [];
  const engine = new Engine(async () => {
    workers.push(new FakeWorker());
    return workers.at(-1) as unknown as Worker;
  });
  return { engine, workers };
}

describe('Engine', () => {
  it('starts with the first question, and only once', async () => {
    const { engine, workers } = setUp();
    expect(workers).toHaveLength(0);
    const first = engine.evaluate(START, { depth: 12, time: 300 });
    await settle();
    expect(workers[0].heard).toEqual([`position fen ${START}`, 'go depth 12 movetime 300']);
    workers[0].finish(30);
    expect(await first).toEqual({ score: { cp: 30 }, line: ['e2e4', 'e7e5'], depth: 12 });
    void engine.evaluate(AFTER_E4, { depth: 12 });
    await settle();
    expect(workers).toHaveLength(1);
  });

  it('answers one question after the other', async () => {
    const { engine, workers } = setUp();
    const answers = [START, AFTER_E4].map((fen) => engine.evaluate(fen, { depth: 12 }));
    await settle();
    expect(workers[0].heard).not.toContain(`position fen ${AFTER_E4}`);
    workers[0].finish(30);
    await settle();
    expect(workers[0].heard).toContain(`position fen ${AFTER_E4}`);
    workers[0].finish(30);
    expect((await Promise.all(answers)).map(({ score }) => score)).toEqual([
      { cp: 30 },
      { cp: -30 },
    ]);
  });

  it('compares several moves, the best one first', async () => {
    const { engine, workers } = setUp();
    const answer = engine.compare(START, { depth: 3, lines: 2, time: 300 });
    await settle();
    expect(workers[0].heard).toEqual([
      'setoption name MultiPV value 2',
      `position fen ${START}`,
      'go depth 3 movetime 300',
    ]);
    workers[0].say(1, 30, 'd2d4 d7d5');
    workers[0].say(2, 20, 'g1f3 g8f6');
    workers[0].say(2, 25, 'c2c4 c7c5');
    workers[0].finish(35);
    expect((await answer).map(({ score, line }) => [score, line[0]])).toEqual([
      [{ cp: 35 }, 'e2e4'],
      [{ cp: 25 }, 'c2c4'],
    ]);
  });

  it('goes back to one line after that, also after a crash', async () => {
    const { engine, workers } = setUp();
    void engine.compare(START, { depth: 3, lines: 2 });
    void engine.evaluate(AFTER_E4, { depth: 12, time: 300 });
    await settle();
    workers[0].finish(30);
    await settle();
    expect(workers[0].heard.slice(-3)).toEqual([
      'setoption name MultiPV value 1',
      `position fen ${AFTER_E4}`,
      'go depth 12 movetime 300',
    ]);
    workers[0].crash();
    await settle();
    expect(workers[1].heard).toEqual([`position fen ${AFTER_E4}`, 'go depth 12 movetime 300']);
  });

  it('forgets earlier searches only when it is asked to', async () => {
    const { engine, workers } = setUp();
    void engine.compare(START, { depth: 1, lines: 1, isFresh: true });
    await settle();
    expect(workers[0].heard[0]).toBe('ucinewgame');
    workers[0].finish(30);
    void engine.evaluate(START, { depth: 12 });
    await settle();
    expect(workers[0].heard.filter((line) => line === 'ucinewgame')).toHaveLength(1);
  });

  it('stops a cancelled search and goes on with the next question', async () => {
    const { engine, workers } = setUp();
    const cancel = new AbortController();
    const cancelled = engine.evaluate(START, { depth: 30, signal: cancel.signal });
    const waiting = engine.evaluate(START, { depth: 30, signal: cancel.signal });
    const next = engine.evaluate(AFTER_E4, { depth: 12 });
    await settle();
    cancel.abort();
    await expect(cancelled).rejects.toThrow(/abort/i);
    await expect(waiting).rejects.toThrow(/abort/i);
    await settle();
    expect(workers[0].heard.filter((line) => line.startsWith('position'))).toEqual([
      `position fen ${START}`,
      `position fen ${AFTER_E4}`,
    ]);
    workers[0].finish(12);
    expect((await next).score).toEqual({ cp: -12 });
  });

  it('starts again after a crash and answers the same question', async () => {
    const { engine, workers } = setUp();
    const answer = engine.evaluate(START, { depth: 12 });
    await settle();
    workers[0].crash();
    await settle();
    expect(workers[0].isTerminated).toBe(true);
    workers[1].finish(25);
    expect((await answer).score).toEqual({ cp: 25 });
  });

  it('gives up after a second crash with a sentence for the visitor', async () => {
    const { engine, workers } = setUp();
    const answer = engine.evaluate(START, { depth: 12 });
    const failure = expect(answer).rejects.toThrow('The chess engine stopped working.');
    await settle();
    workers[0].crash();
    await settle();
    workers[1].crash();
    await failure;
  });

  it('says so if the browser cannot run it, and does not try twice', async () => {
    let starts = 0;
    const engine = new Engine(async () => {
      starts++;
      throw new EngineError('This browser cannot run the chess engine.');
    });
    await expect(engine.evaluate(START, { depth: 12 })).rejects.toThrow(EngineError);
    expect(starts).toBe(1);
  });

  it('knows the end of a game without a search', async () => {
    const { engine, workers } = setUp();
    const mated = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';
    const stalemate = '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1';
    expect(await engine.evaluate(mated, { depth: 12 })).toMatchObject({
      score: { mate: -1 },
      line: [],
    });
    expect(await engine.evaluate(stalemate, { depth: 12 })).toMatchObject({
      score: { cp: 0 },
      line: [],
    });
    expect(workers).toHaveLength(0);
  });

  it('ends a running search when it is closed', async () => {
    const { engine, workers } = setUp();
    const answer = engine.evaluate(START, { depth: 30 });
    await settle();
    engine.close();
    await expect(answer).rejects.toThrow(/abort/i);
    expect(workers[0].isTerminated).toBe(true);
  });
});
