/**
 * The outline of White's share in a box that is one unit wide for every position and 100 units high.
 * Every position is one column, like a file of the board. The shape ends at the first position
 * that the engine has not looked at yet, so it grows with the analysis.
 */
export function drawShare(shares: (number | undefined)[]): { path: string; reached: number } {
  const known = shares.findIndex((share) => share === undefined);
  const reached = known < 0 ? shares.length : known;
  if (reached === 0) return { path: '', reached };
  const columns = shares
    .slice(0, reached)
    .map((share, index) => `V${round(100 - share!)}H${index + 1}`);
  return { path: `M0,100${columns.join('')}V100Z`, reached };
}

const round = (value: number): number => Math.round(value * 10) / 10;

/** The position under the pointer */
export function indexAt(x: number, width: number, positions: number): number {
  if (width <= 0 || positions <= 0) return 0;
  return Math.max(0, Math.min(positions - 1, Math.floor((x / width) * positions)));
}

/**
 * Where the signs of the moments stand above the curve, in pixels. Each wants to stand over its move.
 * Signs that would cover each other move apart, and none leaves the curve.
 */
export function placeSigns(wanted: number[], size: number, width: number): number[] {
  const placed: number[] = [];
  for (const [index, x] of wanted.entries()) {
    const earliest = index === 0 ? 0 : placed[index - 1] + size;
    placed.push(Math.max(earliest, x - size / 2));
  }
  let latest = width - size;
  for (let index = placed.length - 1; index >= 0; index--) {
    placed[index] = Math.max(0, Math.min(placed[index], latest));
    latest = placed[index] - size;
  }
  return placed;
}
