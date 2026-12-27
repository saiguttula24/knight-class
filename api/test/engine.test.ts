import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, afterEach, describe, mock, test } from 'node:test';
import { createEngine, readInfo } from '../src/engine';
import files from '../src/engine/stockfish-19-lite-single.json';
import { missedFork } from './helpers/scenes';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
/** White mates with Qxf7 */
const SCHOLAR = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 0 4';
const MATED = 'r1bqkbnr/pppp1Qpp/2n5/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4';
const STALEMATE = '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1';

describe('the engine', () => {
  const engine = createEngine();
  after(() => engine.close());

  test('is the same one as in the browser', () => {
    const inBrowser = (ending: string) => readFileSync(join(__dirname, '../../web/public/engine/stockfish-19-lite-single.' + ending));
    assert.ok(Buffer.from(files.program, 'base64').equals(inBrowser('js')));
    assert.ok(Buffer.from(files.network, 'base64').equals(inBrowser('wasm')));
  });

  test('finds a mate and counts it from the side of White', async () => {
    assert.deepEqual(await engine.evaluate(SCHOLAR, { depth: 8 }), { score: { mate: 1 }, line: ['f3f7'], depth: 8 });
  });

  test('knows without a search when a game is over', async () => {
    assert.deepEqual(await engine.evaluate(MATED, { depth: 8 }), { score: { mate: 1 }, line: [], depth: 0 });
    assert.deepEqual(await engine.evaluate(STALEMATE, { depth: 8 }), { score: { cp: 0 }, line: [], depth: 0 });
  });

  test('answers questions that come at the same time one after the other', async () => {
    const [start, mate, again] = await Promise.all([START, SCHOLAR, START].map((fen) => engine.evaluate(fen, { depth: 6 })));
    assert.ok(start && 'cp' in start.score && Math.abs(start.score.cp) < 100);
    assert.equal(mate?.line[0], 'f3f7');
    assert.equal(again, start, 'the second answer comes from the memory');
  });

  test('stops when nobody waits any more, and goes on with the next question', async () => {
    const stop = new AbortController();
    const long = engine.evaluate('r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', { depth: 60, signal: stop.signal });
    setTimeout(() => stop.abort(), 50);
    await assert.rejects(long, { name: 'AbortError' });
    assert.equal((await engine.evaluate(SCHOLAR, { depth: 5 })).line[0], 'f3f7');
  });

  test('gives the same answer again, whatever it was asked in between', async () => {
    const [first, second] = [createEngine(), createEngine()], position = missedFork.facts.move.before;
    const alone = await first.evaluate(position, { depth: 10 });
    await second.evaluate(missedFork.facts.move.after, { depth: 10 });
    assert.deepEqual(await second.evaluate(position, { depth: 10 }), alone);
    first.close();
    second.close();
  });

  test('does not search again what somebody has studied before', async () => {
    const saved = { score: { cp: 12 }, line: ['e2e4'], depth: 30 }, studied = createEngine({ known: () => [[START, saved]] });
    assert.equal(await studied.evaluate(START.replace('0 1', '4 9'), { depth: 5 }), saved);
  });

  test('leaves the global fetch alone', () => assert.equal(typeof fetch, 'function'));
});

describe('an engine that fails', () => {
  const folder = mkdtempSync(join(tmpdir(), 'engine-'));
  const write = (name: string, code: string) => {
    const file = join(folder, name);
    writeFileSync(file, code);
    return file;
  };
  after(() => rmSync(folder, { recursive: true }));
  afterEach(() => mock.restoreAll());

  /** Fails the first time and works the second time, because it leaves a file behind */
  const failOnce = (name: string, failure: string) => write(name, `
    const { existsSync, writeFileSync } = require('node:fs');
    const isFirst = !existsSync(__filename + '.seen');
    writeFileSync(__filename + '.seen', '');
    process.stdin.on('data', () => {
      if (isFirst) { ${failure} }
      process.stdout.write('info depth 3 seldepth 3 score cp 20 nodes 1 pv e2e4\\nbestmove e2e4\\n');
    });`);

  for (const [kind, failure] of [['crashes', 'throw new Error("crash");'], ['ends', 'process.exit(1);'], ['hangs', 'return;']] as const) {
    test(`is replaced if it ${kind}`, async () => {
      const errors = mock.method(console, 'error', () => {});
      const engine = createEngine({ file: failOnce(`${kind}.js`, failure), longest: 0, patience: 1500 });
      assert.deepEqual(await engine.evaluate(START, { depth: 3 }), { score: { cp: 20 }, line: ['e2e4'], depth: 3 });
      assert.equal(errors.mock.callCount(), 1);
      engine.close();
    });
  }

  test('says so if it fails again', async () => {
    mock.method(console, 'error', () => {});
    const engine = createEngine({ file: write('broken.js', 'throw new Error("broken");') });
    await assert.rejects(engine.evaluate(START, { depth: 3 }), /The engine has stopped/);
  });
});

describe('reading the lines of the engine', () => {
  const black = START.replace(' w ', ' b ');

  test('turns the score to the side of White', () => {
    assert.deepEqual(readInfo('info depth 9 seldepth 12 multipv 1 score cp 33 nodes 5 nps 3 hashfull 0 time 14 pv e7e5 g1f3', black), { score: { cp: -33 }, line: ['e7e5', 'g1f3'], depth: 9 });
    assert.deepEqual(readInfo('info depth 9 score mate -2 nodes 5 pv e7e5', black), { score: { mate: 2 }, line: ['e7e5'], depth: 9 });
    assert.deepEqual(readInfo('info depth 9 score cp 0 nodes 5 pv e7e5', black)?.score, { cp: 0 });
  });

  test('skips scores that are only a limit', () => {
    assert.equal(readInfo('info depth 19 seldepth 27 multipv 1 score cp 34 lowerbound nodes 339638 pv e2e4', START), undefined);
    assert.equal(readInfo('info string NNUE evaluation', START), undefined);
  });
});
