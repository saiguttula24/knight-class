import { sites } from './samples';
import { SiteClient } from './site-client';

const asked = () => vi.mocked(fetch).mock.calls.map(([address]) => String(address));

/** An answer that arrives when the test says so */
function slowAnswer() {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({ start: (one) => void (controller = one) });
  return {
    response: new Response(body),
    send: (text: string) => controller.enqueue(new TextEncoder().encode(text)),
    end: () => controller.close(),
    fail: (error: unknown) => controller.error(error),
  };
}

const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('SiteClient', () => {
  let client: SiteClient;
  const answerWith = (answer: unknown) =>
    vi.spyOn(globalThis, 'fetch').mockImplementation(sites({ 'https://lichess.org/a': answer }));

  beforeEach(() => void (client = new SiteClient('lichess', 'https://lichess.org')));
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('asks one thing at a time, and the next one when the answer is read', async () => {
    const slow = slowAnswer();
    const fetching = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(slow.response);
    fetching.mockResolvedValueOnce(new Response('2'));
    const answers = [client.json('/first'), client.json('/second')];
    await settle();
    slow.send('1');
    await settle();
    expect(asked()).toEqual(['https://lichess.org/first']);
    slow.end();
    expect(await Promise.all(answers)).toEqual([1, 2]);
  });

  it('hands over every line as soon as it is there, and nothing for a broken one', async () => {
    const slow = slowAnswer();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(slow.response);
    const lines = client.lines('/a');
    slow.send('{"id":1}\n{"id"');
    expect((await lines.next()).value).toEqual({ id: 1 });
    slow.send(':2,}\n{"id":3}');
    slow.end();
    expect((await lines.next()).value).toBeUndefined();
    expect((await lines.next()).value).toEqual({ id: 3 });
    expect((await lines.next()).done).toBe(true);
  });

  it('leaves the site alone for a minute after it got too many requests', async () => {
    vi.useFakeTimers({ toFake: ['performance'] });
    answerWith(429);
    await expect(client.json('/a')).rejects.toMatchObject({ reason: 'busy', site: 'lichess' });
    answerWith([1]);
    vi.advanceTimersByTime(59_000);
    await expect(client.json('/a')).rejects.toMatchObject({ reason: 'busy' });
    expect(asked()).toHaveLength(1);
    vi.advanceTimersByTime(2_000);
    expect(await client.json('/a')).toEqual([1]);
  });

  it.each([
    [404, 'not-found'],
    [410, 'not-found'],
    [401, 'not-supported'],
    [403, 'not-supported'],
    [500, 'offline'],
    [503, 'offline'],
  ])('explains status %i as %s', async (status, reason) => {
    answerWith(status);
    await expect(client.json('/a')).rejects.toMatchObject({ reason, site: 'lichess' });
  });

  it('tells a lost connection from an answer that nobody can read', async () => {
    answerWith(new TypeError('Failed to fetch'));
    await expect(client.json('/a')).rejects.toMatchObject({ reason: 'offline' });
    answerWith('<!doctype html>');
    await expect(client.json('/a')).rejects.toMatchObject({ reason: 'unreadable' });

    const slow = slowAnswer();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(slow.response);
    const answer = client.json('/a');
    slow.send('{"id"');
    slow.fail(new TypeError('network error'));
    await expect(answer).rejects.toMatchObject({ reason: 'offline' });
  });

  it('gives up on a site that says nothing any more, and asks again later', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      (_, options) =>
        new Promise((_, reject) => {
          options!.signal!.addEventListener('abort', () => reject(options!.signal!.reason));
        }),
    );
    const failure = expect(client.json('/a')).rejects.toMatchObject({ reason: 'offline' });
    await vi.advanceTimersByTimeAsync(16_000);
    await failure;
    answerWith('"back"');
    expect(await client.json('/a')).toBe('back');
  });

  it('waits for a site that is slow but goes on talking', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const slow = slowAnswer();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (_, options) => {
      options!.signal!.addEventListener('abort', () => slow.fail(options!.signal!.reason));
      return slow.response;
    });
    const answer = client.json('/a');
    for (const piece of ['[1', ',2', ',3]']) {
      await vi.advanceTimersByTimeAsync(10_000);
      slow.send(piece);
    }
    slow.end();
    expect(await answer).toEqual([1, 2, 3]);
  });

  it('is no problem if the visitor does not want the answer any more', async () => {
    const cancel = new AbortController();
    const slow = slowAnswer();
    vi.spyOn(globalThis, 'fetch').mockImplementationOnce(async (_, options) => {
      options!.signal!.addEventListener('abort', () => slow.fail(options!.signal!.reason));
      return slow.response;
    });
    const running = client.json('/running', { signal: cancel.signal });
    const waiting = client.json('/waiting', { signal: cancel.signal });
    const next = client.json('/a');
    await settle();
    answerWith(['next']);
    cancel.abort();
    await expect(running).rejects.toThrow(/abort/i);
    await expect(waiting).rejects.toThrow(/abort/i);
    expect(await next).toEqual(['next']);
    expect(asked()).toEqual(['https://lichess.org/running', 'https://lichess.org/a']);
  });
});
