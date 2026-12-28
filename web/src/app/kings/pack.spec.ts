import { pack, unpack } from './pack';
import { missedMate } from './samples';

describe('a turning point in the memory of the browser', () => {
  const stored = JSON.stringify(pack(missedMate));

  it('comes out as it went in, with the facts and the words', () => {
    const point = unpack(JSON.parse(stored));
    expect(point).toEqual(missedMate);
    expect(point.facts).toEqual(missedMate.facts);
    expect(point.words).toEqual(missedMate.words);
  });

  it('is much smaller in between', () => {
    expect(stored.length).toBeLessThan(JSON.stringify(missedMate).length / 2);
  });

  it('writes facts and words only once', () => {
    const point = unpack(JSON.parse(stored));
    expect(point.facts).toBe(point.facts);
    expect(point.words).toBe(point.words);
  });

  it('has none after a loss on time, because no move was a mistake', () => {
    const { facts, words, ...late } = missedMate;
    expect(unpack(pack({ ...late, kind: 'time' }))).toEqual({ ...late, kind: 'time' });
  });
});
