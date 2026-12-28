import { Api } from './api';

/** A server that sends some lines and then nothing, but keeps the connection */
const answerWith = (...lines: string[]) =>
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (_address, options) => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const line of lines) controller.enqueue(new TextEncoder().encode(`${line}\n`));
        options!.signal!.addEventListener('abort', () =>
          controller.error(new DOMException('Aborted', 'AbortError')),
        );
      },
    });
    return new Response(body, { status: 200 });
  });

describe('Api', () => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('gives up on a server that says nothing any more', async () => {
    answerWith('{"type":"step","text":"Looking at 4. Nxe5"}');
    const events = new Api().startLesson(
      { moves: ['e2e4'], side: 'white', plies: [1] },
      new AbortController().signal,
    );

    expect((await events.next()).value).toEqual({ type: 'step', text: 'Looking at 4. Nxe5' });
    const next = expect(events.next()).rejects.toThrow('Aborted');
    await vi.advanceTimersByTimeAsync(71_000);
    await next;
  });
});
