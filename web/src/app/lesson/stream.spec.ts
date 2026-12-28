import { readEvents, takeLines } from './stream';

const streamOf = (...pieces: string[]): ReadableStream<BufferSource> =>
  new ReadableStream({
    start(controller) {
      for (const piece of pieces) controller.enqueue(new TextEncoder().encode(piece));
      controller.close();
    },
  });

async function all<T>(events: AsyncGenerator<T>): Promise<T[]> {
  const list: T[] = [];
  for await (const event of events) list.push(event);
  return list;
}

describe('an answer that arrives in pieces', () => {
  it('hands over complete lines and keeps the rest', () => {
    expect(takeLines('', '{"a":1}\n{"b"')).toEqual({ lines: ['{"a":1}'], rest: '{"b"' });
    expect(takeLines('{"b"', ':2}\n')).toEqual({ lines: ['{"b":2}'], rest: '' });
  });

  it('skips empty lines', () => {
    expect(takeLines('', '\n\n{"a":1}\n\n').lines).toEqual(['{"a":1}']);
  });

  it('reads one event per line, also when a line is cut in the middle', async () => {
    const events = await all(
      readEvents(streamOf('{"type":"step","text":"One"}\n{"type":"st', 'ep","text":"Two"}\n')),
    );

    expect(events).toEqual([
      { type: 'step', text: 'One' },
      { type: 'step', text: 'Two' },
    ]);
  });

  it('reads the last event if the answer does not end with a new line', async () => {
    expect(await all(readEvents(streamOf('{"type":"step","text":"One"}')))).toEqual([
      { type: 'step', text: 'One' },
    ]);
  });

  it('keeps letters whole that arrive in two pieces', async () => {
    const bytes = new TextEncoder().encode('{"text":"14… Qxb2"}\n');
    const cut = new ReadableStream<BufferSource>({
      start(controller) {
        controller.enqueue(bytes.slice(0, 13));
        controller.enqueue(bytes.slice(13));
        controller.close();
      },
    });

    expect(await all(readEvents(cut))).toEqual([{ text: '14… Qxb2' }]);
  });

  it('gives nothing for an empty answer', async () => {
    expect(await all(readEvents(streamOf()))).toEqual([]);
  });
});
