import { smoothLine } from './line';

describe('a smooth line', () => {
  it('goes through all of its points', () => {
    const line = smoothLine([
      [0, 50],
      [10, 20],
      [20, 80],
    ]);
    expect(line).toMatch(/^M0 50C/);
    expect(line).toMatch(/ 10 20C/);
    expect(line).toMatch(/ 20 80$/);
  });

  it('is flat where it turns, so it never swings over a point', () => {
    const [, first, second] = smoothLine([
      [0, 50],
      [9, 20],
      [18, 80],
    ]).split('C');
    expect(first.split(' ')[3]).toBe('20');
    expect(second.split(' ')[1]).toBe('20');
  });

  it('can begin with nothing or a single point', () => {
    expect(smoothLine([])).toBe('');
    expect(smoothLine([[3, 40]])).toBe('M3 40');
  });
});
