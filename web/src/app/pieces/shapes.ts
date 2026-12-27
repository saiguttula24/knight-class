export type PieceLetter = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

/** An outline and the lines drawn on it, as SVG paths in a square of 100 by 100. */
export interface Shape {
  outline: string;
  details: string;
  eye?: string;
}

// The flat version of the 3D set in Sai's portfolio. A turned piece is half an outline, like the profile
// on a lathe: x is the distance from the axis, y the height above the ground.

/** Two numbers: a straight line to x, y. Six: a curve with two handles and its end. */
type Segment = number[];

const AXIS = 50;
const GROUND = 89;

/** An SVG path command. The side is 1 for the right half and -1 for the left one. */
function draw(segment: Segment, side: 1 | -1): string {
  const numbers = segment.map((n, i) => (i % 2 ? GROUND - n : AXIS + side * n));
  return (segment.length === 2 ? 'L' : 'C') + numbers.map((n) => +n.toFixed(2)).join(' ');
}

/** Turns half an outline around the axis: up on the right side, down again on the left. */
const turned = (half: Segment[]): string => around(half, '');

/** The same with something else than an axis between the two sides. */
function around(half: Segment[], middle: string): string {
  const starts = [[0, 0], ...half.map((segment) => segment.slice(-2))];
  const down = half
    .map((segment, i) =>
      segment.length === 2
        ? starts[i]
        : [segment[2], segment[3], segment[0], segment[1], ...starts[i]],
    )
    .reverse();
  const [right, left] = [half.map((s) => draw(s, 1)), down.map((s) => draw(s, -1))];
  return `M${AXIS} ${GROUND}${right.join('')}${middle}${left.join('')}Z`;
}

const across = (x: number, y: number) => `M${AXIS - x} ${GROUND - y}h${2 * x}`;

/** The stepped foot that all pieces share */
const foot = (w: number): Segment[] => [
  [w - 2, 0],
  [w - 0.7, 0, w, 0.7, w, 2],
  [w, 6.5],
  [w, 9.8, w - 2, 11, w - 4.5, 11.5],
];
/** From the foot up to a neck, in one hollow curve */
const waist = (w: number, neck: number, y: number): Segment[] => [
  [w - 4.5, 14.2, w - 6.5, 15.3, w - 9, 17],
  [w - 15.5, 21.4, neck, 17 + (y - 17) * 0.45, neck, y],
];
/** A disc with a round edge. The neck flares out to carry it. */
const collar = (r: number, y: number, neck: number): Segment[] => [
  [neck, y + 2.8, r - 7, y + 4.2, r - 2.2, y + 4.6],
  [r + 0.6, y + 4.8, r + 0.6, y + 9.4, r - 2.2, y + 9.4],
  [neck, y + 9.6],
];
/** A part of a circle, from one angle to the other. 0 is on the right, 90 on top. */
function arc(x: number, y: number, r: number, from: number, to: number): Segment[] {
  const steps = Math.ceil((to - from) / 90);
  const turn = ((to - from) / steps) * (Math.PI / 180);
  const pull = (4 / 3) * Math.tan(turn / 4);
  return Array.from({ length: steps }, (_, i) => {
    const start = from * (Math.PI / 180) + i * turn;
    const [ax, ay] = [Math.cos(start), Math.sin(start)];
    const [bx, by] = [Math.cos(start + turn), Math.sin(start + turn)];
    const unit = [ax - ay * pull, ay + ax * pull, bx + by * pull, by - bx * pull, bx, by];
    return unit.map((n, k) => (k % 2 ? y : x) + n * r);
  });
}

const pawn: Shape = {
  outline: turned([
    ...foot(26),
    ...waist(26, 7.5, 28),
    ...collar(16, 28, 7.5),
    ...arc(0, 48, 13, -53, 90),
  ]),
  details: across(21, 11.6),
};

const rook: Shape = {
  outline: turned([
    ...foot(30),
    ...waist(30, 14, 36),
    ...collar(20.5, 36, 14),
    [15.5, 49.5, 22, 48.5, 22, 53],
    [22, 65],
    [13.5, 65],
    [13.5, 59.5],
    [5, 59.5],
    [5, 65],
    [0, 65],
  ]),
  details: across(25, 11.6) + across(21, 53.5),
};

const bishop: Shape = {
  outline: turned([
    ...foot(30),
    ...waist(30, 8.5, 36),
    ...collar(18, 36, 8.5),
    [13.5, 49, 17.8, 53, 17.3, 59.5],
    [16.5, 66.5, 8, 71, 3.6, 74],
    ...arc(0, 76.7, 4.6, -36, 90),
  ]),
  details: across(25, 11.6) + 'M62 21L52.5 32',
};

const queen: Shape = {
  outline: turned([
    ...foot(31),
    ...waist(31, 10, 41),
    ...collar(20.5, 41, 10),
    [12, 57, 18.5, 60, 22.6, 67.4],
    ...arc(24.6, 70.8, 3.9, -118, 165),
    [16, 65.5],
    [14, 71.6],
    ...arc(12.8, 75.2, 3.9, -65, 215),
    [5.6, 66.5],
    [2.2, 73.7],
    ...arc(0, 77.2, 4.3, -55, 90),
  ]),
  details: across(26, 11.6),
};

const king: Shape = {
  outline: turned([
    ...foot(31),
    ...waist(31, 11, 41),
    ...collar(21.5, 41, 11),
    [12.5, 56, 18.5, 58.5, 21.5, 63.5],
    [23, 66, 21.8, 67.8, 19.5, 68.5],
    [14, 70.2, 8, 70.8, 3.6, 71],
    [3.6, 74],
    [9.5, 74],
    [9.5, 80.5],
    [3.6, 80.5],
    [3.6, 85],
    [0, 85],
  ]),
  details: across(26, 11.6),
};

/** The side view of a horse: up the neck, over the ear and the nose, and down the chest */
const HORSE =
  'C75.5 72 76.5 60 75.3 50C74 37 67 26.5 57 23C56 19.5 54.5 16.5 52 14C50 16.5 48.8 20 48 23.5' +
  'C42.5 26 38.5 30.5 35.5 35.5C32 40.5 27 43.5 24.8 47.5C22.8 51.5 24.2 56.7 28.3 57.3' +
  'C31.5 57.8 33.5 55.5 36.5 55C41.5 54.3 45.5 53.5 48.5 49.5C49.5 57 42.5 61 36.5 65C31 68.5 24.5 71 24.5 77.5';

const knight: Shape = {
  outline: around(foot(30), HORSE),
  details: across(25, 11.6) + 'M71 37.3L63.5 40M74.3 47L65.5 49M75 57.5L66 58.5',
  eye: 'M41 35a2.4 2.4 0 1 0 4.8 0a2.4 2.4 0 1 0 -4.8 0Z',
};

export const SHAPES: Record<PieceLetter, Shape> = {
  p: pawn,
  n: knight,
  b: bishop,
  r: rook,
  q: queen,
  k: king,
};

export const NAMES: Record<PieceLetter, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};
