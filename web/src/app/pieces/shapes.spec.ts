import { SHAPES } from './shapes';

/** All points of an outline. The paths have only absolute M, L and C commands. */
const pointsOf = (path: string): number[][] =>
  [...path.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)]);

describe('SHAPES', () => {
  const outlines = Object.values(SHAPES).map(({ outline }) => pointsOf(outline));

  it('stay inside of their square and stand on the same ground', () => {
    for (const points of outlines) {
      const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
      expect(Math.min(...xs, ...ys)).toBeGreaterThan(0);
      expect(Math.max(...xs)).toBeLessThan(100);
      expect(Math.max(...ys)).toBe(89);
    }
  });

  it('have the heights of a real set', () => {
    const top = (letter: keyof typeof SHAPES) =>
      Math.min(...pointsOf(SHAPES[letter].outline).map(([, y]) => y));
    const tops = (['p', 'r', 'n', 'b', 'q', 'k'] as const).map(top);
    expect(tops).toEqual([...tops].sort((a, b) => b - a));
  });
});
