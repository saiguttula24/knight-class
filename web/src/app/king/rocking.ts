/*
  The king is one rigid piece of wood. It rocks over the edge of its foot and over its crown, gravity pulls,
  and every knock on the ground takes a part of the speed away. All movements come from this one idea,
  and the sounds hang on the same knocks.

  0 degrees is upright, 90 points to the side on which the king lies. Times are in milliseconds, speeds in
  degrees per second, and one unit of length is a hundredth of the box around the king.
*/

type Point = [x: number, y: number];

export interface Knock {
  at: number;
  speed: number;
  /** 0 if the foot hits the ground, LYING if the crown does */
  tilt: number;
}
export interface Swing {
  /** One tilt for every millisecond */
  tilts: number[];
  knocks: Knock[];
  /** How far the king still has to slide to its place */
  slide?: (at: number) => number;
}

interface Start {
  tilt: number;
  speed?: number;
  /** The speed after the first knock, for a king that pushes itself off the ground */
  kick?: number;
  gravity?: number;
  /** The part of the speed that is left after a knock */
  bounce?: number;
  /** The acceleration while the king is held. Without an answer, gravity takes over. */
  held?: (at: number, tilt: number) => number | undefined;
  /** The king stops at the top of the first swing to its own side that is not higher than this. */
  holdsAt?: number;
}

export const DEGREE = Math.PI / 180;
/** Slower than this after a knock, a king is still. */
const STILL = 25;
const LONGEST = 5000;

/** The foot from its middle to its edge */
export const FOOT = 31;
/** The height of the center of mass: a king is heavy at the bottom. */
const CENTER = 27;
/** The two points on which a lying king rests, measured from the middle of the foot */
const FOOT_SIDE: Point = [30.9, 7.6];
const CROWN: Point = [22.1, 66];
/** Everything that can touch the ground. The edge of the foot is a little round. */
const EDGES: Point[] = [
  [29, 0],
  [29.9, 0.15],
  [30.6, 0.65],
  [FOOT, 2],
  [FOOT, 6.5],
  FOOT_SIDE,
  CROWN,
  [21.5, 67.3],
];

const [across, along] = [FOOT_SIDE[0] - CROWN[0], CROWN[1] - FOOT_SIDE[1]];
/** The tilt of a king that lies on the ground */
export const LYING = 90 + Math.atan(across / along) / DEGREE;
/** The distance between the two points on which it rests */
export const LENGTH = Math.hypot(across, along);

/** The point of a tilted king that touches the ground, and how far below the middle of the foot it is */
export function touch(tilt: number): { edge: Point; depth: number } {
  const [sin, cos] = [Math.sin(tilt * DEGREE), Math.cos(tilt * DEGREE)];
  const depthOf = ([x, y]: Point) => x * sin - y * cos;
  const edge = EDGES.reduce((a, b) => (depthOf(b) > depthOf(a) ? b : a));
  return { edge, depth: depthOf(edge) };
}

/** How steeply the king climbs when it tilts further: 1 on the edge of its foot, 0 in balance, less if it falls */
function climb(tilt: number): number {
  const angle = Math.abs(tilt);
  const [x, y] = touch(angle).edge;
  const slope = x * Math.cos(angle * DEGREE) - (CENTER - y) * Math.sin(angle * DEGREE);
  return (Math.sign(tilt) * slope) / FOOT;
}

/** Lets the king go and follows it until it is still. */
export function swing(start: Start): Swing {
  const { kick, gravity = 3500, bounce = 0.5, held, holdsAt = 0 } = start;
  let { tilt, speed = 0 } = start;
  const tilts = [tilt];
  const knocks: Knock[] = [];
  for (let at = 1; at < LONGEST; at++) {
    const before = { tilt, speed };
    speed += (held?.(at, tilt) ?? -gravity * climb(tilt)) / 1000;
    tilt += speed / 1000;
    const isTop = before.speed > 0 && speed <= 0;
    if (isTop && tilt > 0 && tilt < holdsAt) break;
    const flat = [0, LYING].find((rest) => (before.tilt - rest) * (tilt - rest) < 0);
    if (flat === undefined) {
      tilts.push(tilt);
      continue;
    }
    knocks.push({ at, speed: Math.abs(speed), tilt: flat });
    tilts.push(flat);
    tilt = flat;
    speed = kick && knocks.length === 1 ? kick : speed * bounce;
    if (Math.abs(speed) < STILL) break;
  }
  return { tilts, knocks };
}
