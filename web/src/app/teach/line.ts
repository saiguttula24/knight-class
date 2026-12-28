export type Point = [x: number, y: number];

/** A smooth line that never swings over its own points (monotone cubic) */
export function smoothLine(points: Point[]): string {
  if (points.length === 0) return '';
  const slopes = points.slice(1).map(([x, y], i) => (y - points[i][1]) / (x - points[i][0]));
  const bends = points.map((_, i) => bendOf(slopes[i - 1], slopes[i]));
  const [[x0, y0], ...rest] = points;
  const curves = rest.map(([x, y], i) => {
    const [px, py] = points[i];
    const third = (x - px) / 3;
    const [out, into] = [py + bends[i] * third, y - bends[i + 1] * third];
    return `C${[px + third, out, x - third, into, x, y].map(short).join(' ')}`;
  });
  return `M${short(x0)} ${short(y0)}${curves.join('')}`;
}

/** The slope in a point. It is flat where the line turns, so nothing swings over. */
function bendOf(before: number | undefined, after: number | undefined): number {
  if (before === undefined || after === undefined) return before ?? after ?? 0;
  return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
}

const short = (value: number): number => Math.round(value * 100) / 100;
