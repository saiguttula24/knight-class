import { type Spot, spotOf } from '../../board/geometry';
import { type Camera, project } from './camera';

/** The radius of a circle around a piece, in percent of the picture */
export const RING = 5.2;

export const middleOf = (square: string): Spot => {
  const { x, y } = spotOf(square, 'white');
  return { x: x + 0.5, y: y + 0.5 };
};

const line = (points: Spot[]) =>
  points.map(({ x, y }, i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join('');

/** A line from the edge of one circle to the edge of the other */
export function spoke(from: Spot, to: Spot): string {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  if (length <= 2 * RING) return '';
  const [x, y] = [((to.x - from.x) / length) * RING, ((to.y - from.y) / length) * RING];
  return line([
    { x: from.x + x, y: from.y + y },
    { x: to.x - x, y: to.y - y },
  ]);
}

/** The way of a piece over the board. A knight goes two squares ahead and one to the side. */
function wayOf(from: Spot, to: Spot): Spot[] {
  const [columns, rows] = [Math.abs(to.x - from.x), Math.abs(to.y - from.y)];
  if (columns * rows !== 2) return [from, to];
  return [from, rows === 2 ? { x: from.x, y: to.y } : { x: to.x, y: from.y }, to];
}

/** The point that lies so far from the first one on the way to the second one */
function towards(from: Spot, to: Spot, distance: number): Spot {
  const share = distance / Math.hypot(to.x - from.x, to.y - from.y);
  return { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share };
}

/** In squares: how long and how wide the head is, and how much room the piece at the start gets */
const [HEAD, WING, START] = [0.34, 0.2, 0.44];

/** The dotted line of a plan and its head, as they lie on the board. The line begins at the head. */
export function drawPlan(
  camera: Camera,
  from: string,
  to: string,
): { shaft: string; head: string } {
  const way = wayOf(middleOf(from), middleOf(to));
  const [corner, end] = way.slice(-2);
  const back = towards(end, corner, HEAD);
  const [aside, ahead] = [towards(end, corner, WING), towards(end, corner, -0.06)];
  const wing = { x: aside.y - end.y, y: end.x - aside.x };
  const seen = (points: Spot[]) => line(points.map((point) => project(camera, point)));
  return {
    shaft: seen([
      towards(end, corner, HEAD + 0.1),
      ...way.slice(1, -1),
      towards(way[0], way[1], START),
    ]),
    head: `${seen([
      ahead,
      { x: back.x + wing.x, y: back.y + wing.y },
      { x: back.x - wing.x, y: back.y - wing.y },
    ])}Z`,
  };
}
