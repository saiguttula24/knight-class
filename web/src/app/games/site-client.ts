import { takeLines } from '../lesson/stream';
import type { Site } from './game';
import { GamesProblem, type Reason } from './problem';

/** Milliseconds. Both sites answer within a second or two. One that is silent for so long will not answer any more. */
const PATIENCE = 15_000;
/** Lichess wants a whole minute without requests after it has said that there were too many. */
const PAUSE = 60_000;

/** Asks one site. Both want one request at a time, so the next one starts when the answer before it is read. */
export class SiteClient {
  private previous = Promise.resolve();
  private pauseEnds = 0;

  constructor(
    private readonly site: Site,
    private readonly address: string,
  ) {}

  async json(path: string, options?: RequestInit): Promise<unknown> {
    let answer = '';
    for await (const piece of this.read(path, options)) answer += piece;
    const value = parse(answer);
    if (value === undefined) throw this.problem('unreadable', 'sent something that is no JSON');
    return value;
  }

  /** One JSON value per line, handed over while the answer is still arriving. A broken line is undefined. */
  async *lines(path: string, options?: RequestInit): AsyncGenerator<unknown> {
    let waiting = '';
    for await (const piece of this.read(path, options)) {
      const { lines, rest } = takeLines(waiting, piece);
      waiting = rest;
      yield* lines.map(parse);
    }
    if (waiting.trim()) yield parse(waiting);
  }

  private async *read(path: string, options: RequestInit = {}): AsyncGenerator<string> {
    const finish = await this.takeTurn();
    const stop = new AbortController();
    const wait = () => setTimeout(() => stop.abort(), PATIENCE);
    let timer = wait();
    try {
      options.signal?.throwIfAborted();
      if (performance.now() < this.pauseEnds) throw this.problem('busy', 'needs a pause');
      const signals = [stop.signal, ...(options.signal ? [options.signal] : [])];
      const answer = await fetch(this.address + path, {
        ...options,
        signal: AbortSignal.any(signals),
      });
      if (!answer.ok) throw this.refused(answer.status);
      const reader = answer.body!.pipeThrough(new TextDecoderStream()).getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return;
        clearTimeout(timer);
        timer = wait();
        yield value;
      }
    } catch (error) {
      options.signal?.throwIfAborted();
      throw error instanceof GamesProblem ? error : this.problem('offline', `failed: ${error}`);
    } finally {
      clearTimeout(timer);
      stop.abort();
      finish();
    }
  }

  private async takeTurn(): Promise<() => void> {
    const { previous } = this;
    let finish = () => {};
    this.previous = new Promise((resolve) => (finish = resolve));
    await previous;
    return finish;
  }

  private refused(status: number): GamesProblem {
    if (status === 429) this.pauseEnds = performance.now() + PAUSE;
    return this.problem(REASONS[status] ?? 'offline', `answered with status ${status}`);
  }

  private problem(reason: Reason, what: string): GamesProblem {
    return new GamesProblem(reason, `${this.site} ${what}`, this.site);
  }
}

/** 0 is an answer that leads to another page, like the one where members log in. */
const REASONS: Record<number, Reason> = {
  0: 'not-supported',
  401: 'not-supported',
  403: 'not-supported',
  404: 'not-found',
  410: 'not-found',
  429: 'busy',
};

function parse(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    return undefined;
  }
}
