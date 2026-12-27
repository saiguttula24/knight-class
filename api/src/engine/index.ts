import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { Worker } from 'node:worker_threads';
import { Chess } from 'chess.js';
import type { Evaluation, Score } from '../contract';

export interface Engine {
  /** Score and best play for a position, from White's side. One search at a time, others wait. */
  evaluate(fen: string, options: { depth: number; signal?: AbortSignal }): Promise<Evaluation>;
  /** Until then the thread of the engine keeps the process alive. */
  close(): void;
}

// The first place is right from src/engine and from dist/engine, the second one if a host packs all code into one file.
// The paths are written out in full, because Vercel looks for such paths to find out which files the function needs.
const PLACES = [
  { program: join(__dirname, '../../engine/stockfish-19-lite-single.js'), network: join(__dirname, '../../engine/stockfish-19-lite-single.wasm') },
  { program: join(process.cwd(), 'engine/stockfish-19-lite-single.js'), network: join(process.cwd(), 'engine/stockfish-19-lite-single.wasm') },
];

function findEngine(): string {
  const place = PLACES.find(({ program, network }) => existsSync(program) && existsSync(network));
  if (!place) throw new Error(`The engine files are missing. They should be here: ${PLACES.map(({ program }) => dirname(program)).join(' or ')}`);
  return place.program;
}

const LONGEST_SEARCH = 5000;
/** The engine stops by itself after the longest search. Whoever needs this much longer hangs. */
const PATIENCE = 10 * 1000;
const CACHE_SIZE = 500;

interface EngineOptions {
  /** Another program that speaks UCI, for tests */
  file?: string;
  /** Milliseconds for one search. A slow server stops there and answers with the depth it has reached. */
  longest?: number;
  patience?: number;
  /** Positions that somebody has studied before, asked for when the first question comes */
  known?: () => Iterable<[fen: string, evaluation: Evaluation]>;
}

/**
 * Runs Stockfish in a thread of its own: a search would stop all other requests, a crash would end the whole server,
 * and the engine file removes the global `fetch` from the thread that loads it.
 */
export function createEngine({ file, longest = LONGEST_SEARCH, patience = PATIENCE, known = () => [] }: EngineOptions = {}): Engine {
  const cache = new Map<string, Evaluation>();
  let studied: Map<string, Evaluation> | undefined;
  let worker: Worker | undefined;
  let previous: Promise<unknown> = Promise.resolve();

  function start(): Worker {
    const started = new Worker(file ?? findEngine(), { stdin: true, stdout: true });
    const forget = () => {
      if (worker === started) worker = undefined;
    };
    started.on('error', forget).on('exit', forget);
    return started;
  }

  async function search(fen: string, depth: number, signal?: AbortSignal): Promise<Evaluation> {
    const thread = (worker ??= start());
    const lines = createInterface({ input: thread.stdout });
    return new Promise<Evaluation>((resolve, reject) => {
      let evaluation: Evaluation | undefined;
      const stop = () => thread.stdin?.write('stop\n');
      const timer = setTimeout(() => fail(new Error('The engine does not answer')), longest + patience);
      const crash = (reason: unknown) => fail(new Error('The engine has stopped', { cause: reason }));
      const finish = () => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', stop);
        thread.off('error', crash).off('exit', crash);
        lines.close();
      };
      const fail = (error: Error) => {
        finish();
        // The next search needs a new thread, even if this one takes a moment to end.
        if (worker === thread) worker = undefined;
        void thread.terminate();
        reject(error);
      };

      thread.on('error', crash).on('exit', crash);
      signal?.addEventListener('abort', stop);
      lines.on('line', (line) => {
        evaluation = readInfo(line, fen) ?? evaluation;
        if (!line.startsWith('bestmove')) return;
        if (!evaluation) return fail(new Error(`The engine has no answer for ${fen}`));
        finish();
        resolve(evaluation);
      });
      // Without the memory of earlier searches, the same question always gets the same answer.
      thread.stdin?.write(`ucinewgame\nposition fen ${fen}\ngo depth ${depth} movetime ${longest}\n`);
    });
  }

  async function evaluate(fen: string, depth: number, signal?: AbortSignal): Promise<Evaluation> {
    signal?.throwIfAborted();
    studied ??= new Map([...known()].map(([position, evaluation]) => [getPosition(position), evaluation]));
    const key = `${getPosition(fen)} ${depth}`, answer = studied.get(getPosition(fen)) ?? cache.get(key);
    if (answer) return answer;

    const evaluation = await search(fen, depth, signal).catch((error: unknown) => {
      signal?.throwIfAborted();
      console.error('The engine starts again:', error);
      return search(fen, depth, signal);
    });
    // A search that was stopped has only a first impression.
    signal?.throwIfAborted();
    const [oldest] = cache.keys();
    if (oldest && cache.size >= CACHE_SIZE) cache.delete(oldest);
    cache.set(key, evaluation);
    return evaluation;
  }

  return {
    evaluate(fen, { depth, signal }) {
      const end = evaluateEnd(fen);
      if (end) return Promise.resolve(end);
      const turn = previous.then(() => evaluate(fen, depth, signal));
      previous = turn.catch(() => {});
      return turn;
    },
    close() {
      void worker?.terminate();
      worker = undefined;
    },
  };
}

/** Mate and draw are known from the rules. A finished mate counts like one in a single move, so the winner has every chance. */
function evaluateEnd(fen: string): Evaluation | undefined {
  const chess = new Chess(fen);
  if (chess.isCheckmate()) return { score: { mate: chess.turn() === 'b' ? 1 : -1 }, line: [], depth: 0 };
  if (chess.isStalemate() || chess.isInsufficientMaterial()) return { score: { cp: 0 }, line: [], depth: 0 };
  return undefined;
}

/** The position without the counters of moves, which change nothing for the engine */
const getPosition = (fen: string) => fen.split(' ').slice(0, 4).join(' ');

/** Reads 'info depth 16 … score cp 34 … pv e2e4 e7e5'. The engine counts from the side to move. */
export function readInfo(line: string, fen: string): Evaluation | undefined {
  const [, depth, unit, amount, moves] = /^info depth (\d+) .*\bscore (cp|mate) (-?\d+) (?!lowerbound|upperbound).*? pv (.+)$/.exec(line) ?? [];
  if (!depth || !moves) return undefined;
  const value = Number(amount) * (fen.split(' ')[1] === 'w' ? 1 : -1) || 0;
  const score: Score = unit === 'mate' ? { mate: value } : { cp: value };
  return { score, line: moves.trim().split(' '), depth: Number(depth) };
}
