import { DEGREE, FOOT, LENGTH, LYING, type Swing, touch } from './rocking';

/** What makes a king different from its neighbors */
export interface Place {
  /** The side on which it lies: 1 is the right one, -1 the left one */
  side: number;
  /** How far from the middle of its box it lies, and turned by how much */
  x: number;
  turn: number;
  /** Milliseconds, so that neighbors do not wobble in step */
  late: number;
}

/**
 * Twenty kings on a shelf must not look like twenty copies. For a king that is alone, number 0 lies straight
 * to the right and number 1 straight to the left.
 */
export function placeOf(seed: number): Place {
  if (seed < 2) return { side: seed ? -1 : 1, x: 0, turn: 0, late: 0 };
  const spread = (step: number) => (seed * step) % 1;
  return {
    side: spread(0.7549) < 0.5 ? 1 : -1,
    x: spread(0.5698) * 6 - 3,
    turn: spread(0.3247) * 7 - 3.5,
    late: spread(0.618) * 550,
  };
}

/** Where the edge of the foot touches the ground, from the middle of the box. A lying king fills the box. */
const LIES_AT = -42.6;
/** Up to this tilt the foot holds on to its place. Beyond it, the foot slides away from below the king. */
const GRIP = 15;

/** Puts a tilted king on the ground, as a CSS transform around the middle of its foot. */
export function pose(tilt: number, { side, x, turn }: Place, slide = 0): string {
  // 0 as long as the king stands, 1 when it lies
  const fallen = Math.min(1, Math.max(0, (Math.abs(tilt) - GRIP) / (LYING - GRIP)) ** 1.6);
  const angle = Math.abs(tilt) + turn * fallen;
  const edge = FOOT + (LIES_AT + x - slide - FOOT) * fallen;
  const along = edge - FOOT * Math.cos(angle * DEGREE) - 2 * Math.sin(angle * DEGREE);
  // A shelf is deeper than a line: the end that is turned to the viewer is lower in the picture.
  const closer = LENGTH * Math.sin(Math.abs(turn) * DEGREE) * fallen;
  const down = closer - touch(angle).depth;
  const way = Math.sign(tilt) * side;
  const [right, below, turned] = [way * along, down, way * angle].map((n) => +n.toFixed(2));
  return `translate(${right}%, ${below}%) rotate(${turned}deg)`;
}

export type Frame = { offset: number; transform: string };

/** Eighty pictures are enough for every movement. A knock is a corner in it, so it is always among them. */
export function framesOf({ tilts, knocks, slide }: Swing, place: Place): Frame[] {
  const last = tilts.length - 1;
  const step = Math.ceil(last / 80);
  const moments = new Set([last, ...knocks.map(({ at }) => at)]);
  for (let at = 0; at < last; at += step) moments.add(at);
  return [...moments]
    .sort((a, b) => a - b)
    .map((at) => ({ offset: at / last, transform: pose(tilts[at], place, slide?.(at)) }));
}
