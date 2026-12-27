/** Cuts what has arrived so far into complete lines. The rest waits for the next piece. */
export function takeLines(waiting: string, piece: string): { lines: string[]; rest: string } {
  const lines = (waiting + piece).split('\n');
  const rest = lines.pop() ?? '';
  return { lines: lines.filter((line) => line.trim()), rest };
}

/** One JSON value per line, handed over while the answer is still arriving */
export async function* readEvents<T>(body: ReadableStream<BufferSource>): AsyncGenerator<T> {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let waiting = '';
  for (;;) {
    const { done, value } = await reader.read();
    const { lines, rest } = takeLines(waiting, done ? '\n' : (value ?? ''));
    waiting = rest;
    for (const line of lines) yield JSON.parse(line) as T;
    if (done) return;
  }
}
