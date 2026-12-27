import { Chess } from 'chess.js';
import type { Evaluation } from '../../../../api/src/contract';
import { readInfo } from './uci';

const PROGRAM = '/engine/stockfish-19-lite-single.js';
const NETWORK = '/engine/stockfish-19-lite-single.wasm';
/** Milliseconds. An engine that is silent for longer has crashed. */
const PATIENCE = 15_000;

/** Its message is a sentence for the visitor. */
export class EngineError extends Error {}

export interface SearchOptions {
  depth: number;
  /** Milliseconds. A slow device stops here and answers with the depth it has reached. */
  time?: number;
  signal?: AbortSignal;
}

/** Stockfish in a worker. It starts with the first question and answers one question after the other. */
export class Engine {
  private worker?: Promise<Worker>;
  private previous: Promise<unknown> = Promise.resolve();
  private readonly closing = new AbortController();

  constructor(private readonly start = startStockfish) {}

  /** Score and best play for a position, from White's side. */
  evaluate(fen: string, { depth, time = 5000, signal }: SearchOptions): Promise<Evaluation> {
    const end = evaluateEnd(fen);
    if (end) return Promise.resolve(end);
    const cancelled = AbortSignal.any([this.closing.signal, ...(signal ? [signal] : [])]);
    const turn = this.previous.then(() =>
      this.searchTwice(fen, { depth, time, signal: cancelled }),
    );
    this.previous = turn.catch(() => {});
    return turn;
  }

  close(): void {
    this.closing.abort();
    this.forgetWorker();
  }

  /** A crash can have many reasons on a small device. A fresh engine gets one more chance. */
  private async searchTwice(fen: string, options: Required<SearchOptions>): Promise<Evaluation> {
    try {
      return await this.search(fen, options);
    } catch (error) {
      if (options.signal.aborted || error instanceof EngineError) throw error;
    }
    try {
      return await this.search(fen, options);
    } catch (error) {
      if (options.signal.aborted || error instanceof EngineError) throw error;
      throw new EngineError('The chess engine stopped working. Reload the page and try again.');
    }
  }

  private async search(fen: string, options: Required<SearchOptions>): Promise<Evaluation> {
    const { depth, time, signal } = options;
    signal.throwIfAborted();
    try {
      this.worker ??= this.start();
      const worker = await this.worker;
      signal.throwIfAborted();
      let evaluation: Evaluation | undefined;
      const stop = () => worker.postMessage('stop');
      signal.addEventListener('abort', stop, { once: true });
      await ask(worker, {
        commands: [`position fen ${fen}`, `go depth ${depth} movetime ${time}`],
        last: 'bestmove',
        patience: time + PATIENCE,
        onLine: (line) => (evaluation = readInfo(line, fen) ?? evaluation),
      });
      signal.removeEventListener('abort', stop);
      signal.throwIfAborted();
      if (!evaluation) throw new Error(`No answer for ${fen}`);
      return evaluation;
    } catch (error) {
      if (!signal.aborted) this.forgetWorker();
      throw error;
    }
  }

  private forgetWorker(): void {
    this.worker?.then((worker) => worker.terminate()).catch(() => {});
    this.worker = undefined;
  }
}

async function startStockfish(): Promise<Worker> {
  if (typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') throw cannotRun();
  // Loaded here and not by the worker, which would keep silent about a lost connection or a file it cannot read.
  const network = await loadNetwork();
  if (!WebAssembly.validate(network)) throw cannotRun();
  const address = URL.createObjectURL(new Blob([network], { type: 'application/wasm' }));
  const worker = new Worker(`${PROGRAM}#${encodeURIComponent(address)}`);
  try {
    await ask(worker, { commands: ['uci'], last: 'uciok', patience: PATIENCE });
    return worker;
  } catch {
    worker.terminate();
    throw cannotRun();
  } finally {
    URL.revokeObjectURL(address);
  }
}

async function loadNetwork(): Promise<ArrayBuffer> {
  try {
    const response = await fetch(NETWORK);
    if (response.ok) return await response.arrayBuffer();
  } catch {
    // No connection: the same advice as for a missing file
  }
  throw new EngineError(
    'The chess engine could not be loaded. Check your connection and try again.',
  );
}

const cannotRun = () =>
  new EngineError(
    'This browser cannot run the chess engine. Try a current version of Chrome, Firefox, Safari or Edge.',
  );

interface Talk {
  commands: string[];
  /** How the last line of the answer starts */
  last: string;
  patience: number;
  onLine?: (line: string) => void;
}

function ask(worker: Worker, { commands, last, patience, onLine }: Talk): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => end(new Error('The engine does not answer')), patience);
    const end = (error?: Error) => {
      clearTimeout(timer);
      worker.onmessage = worker.onerror = null;
      if (error) reject(error);
      else resolve();
    };
    worker.onerror = (event) => {
      event.preventDefault();
      end(new Error(event.message));
    };
    worker.onmessage = ({ data }: MessageEvent<string>) => {
      onLine?.(data);
      if (data.startsWith(last)) end();
    };
    commands.forEach((command) => worker.postMessage(command));
  });
}

/** Mate and draw are known from the rules. A finished mate counts like a mate in one, so the winner has every chance. */
function evaluateEnd(fen: string): Evaluation | undefined {
  const chess = new Chess(fen);
  if (chess.isCheckmate()) {
    return { score: { mate: chess.turn() === 'b' ? 1 : -1 }, line: [], depth: 0 };
  }
  if (chess.isStalemate() || chess.isInsufficientMaterial()) {
    return { score: { cp: 0 }, line: [], depth: 0 };
  }
  return undefined;
}
