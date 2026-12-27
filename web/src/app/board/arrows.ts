import type { Spot } from './geometry';

/** played: the move of the game. better: the move of the engine. idea: something to think about. */
export type ArrowKind = 'played' | 'better' | 'idea';

const WIDTHS: Record<ArrowKind, number> = { played: 0.09, better: 0.16, idea: 0.12 };

/** SVG paths for an arrow, one unit is one square. It ends before the center of the target, so the piece there stays visible. */
export function drawArrow(from: Spot, to: Spot, kind: ArrowKind) {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const [ux, uy] = [(to.x - from.x) / length, (to.y - from.y) / length];
  const at = (along: number, aside = 0) => {
    const x = from.x + 0.5 + ux * along - uy * aside;
    const y = from.y + 0.5 + uy * along + ux * aside;
    return `${x.toFixed(3)} ${y.toFixed(3)}`;
  };
  const start = Math.min(0.34, length * 0.2);
  const tip = length - 0.14;
  const wing = 0.09 + WIDTHS[kind] * 0.8;
  const back = tip - wing * 1.6;
  return {
    width: WIDTHS[kind],
    // From the head backwards, so the dashes of an idea always begin at the head
    shaft: `M${at(back + 0.02)}L${at(start)}`,
    head: `M${at(tip)}L${at(back, wing)}L${at(back, -wing)}Z`,
  };
}
