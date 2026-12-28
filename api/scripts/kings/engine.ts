import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { Worker as Thread } from 'node:worker_threads';
import { Engine } from '../../../web/src/app/engine/engine';

const PROGRAM = join(__dirname, '../../../web/public/engine/stockfish-19-lite-single.js');

/** The engine of the website, so that the kings are made with the judge and the opponent that the visitors have. */
export const createEngine = (): Engine => new Engine(startThread);

/** A thread of Node that looks like the worker of a browser */
function startThread(): Promise<Worker> {
  const thread = new Thread(PROGRAM, { stdin: true, stdout: true });
  const worker = {
    onmessage: null as ((event: { data: string }) => void) | null,
    onerror: null as ((event: { message: string; preventDefault(): void }) => void) | null,
    postMessage: (command: string) => void thread.stdin?.write(`${command}\n`),
    terminate: () => void thread.terminate(),
  };
  createInterface({ input: thread.stdout }).on('line', (data) => worker.onmessage?.({ data }));
  thread.on('error', ({ message }) => worker.onerror?.({ message, preventDefault() {} }));
  return Promise.resolve(worker as unknown as Worker);
}
