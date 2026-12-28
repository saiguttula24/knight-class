import type { Spot } from '../../board/geometry';
import type { PieceLetter } from '../../pieces/shapes';
import { type Camera, project } from './camera';

/** The pieces as stacks of discs, in squares */
const BODIES: Record<PieceLetter, { heights: number[]; radii: number[] }> = {
  p: { heights: [0, 0.25, 0.5, 0.66, 0.84, 1], radii: [0.36, 0.27, 0.15, 0.2, 0.18, 0.08] },
  r: { heights: [0, 0.25, 0.6, 0.87, 1.16], radii: [0.4, 0.3, 0.21, 0.25, 0.27] },
  n: { heights: [0, 0.25, 0.5, 1, 1.4], radii: [0.4, 0.32, 0.28, 0.3, 0.1] },
  b: { heights: [0, 0.25, 0.6, 0.9, 1.18, 1.5], radii: [0.4, 0.3, 0.15, 0.21, 0.19, 0.07] },
  q: {
    heights: [0, 0.25, 0.7, 1.1, 1.3, 1.6, 1.74],
    radii: [0.42, 0.31, 0.16, 0.24, 0.16, 0.27, 0.08],
  },
  k: {
    heights: [0, 0.25, 0.75, 1.18, 1.4, 1.65, 2],
    radii: [0.43, 0.32, 0.17, 0.25, 0.17, 0.24, 0.12],
  },
};
/** So many discs lie between two of the named ones. */
const STEPS = 4;

/** Where the middle of a piece is, for a circle around it */
export const HEARTS: Record<PieceLetter, number> = {
  p: 0.42,
  r: 0.55,
  n: 0.55,
  b: 0.65,
  q: 0.7,
  k: 0.75,
};

/** Whether a place in the picture shows a piece that stands on a point of the board */
export function isOnBody(camera: Camera, letter: PieceLetter, foot: Spot, place: Spot): boolean {
  const flatness = Math.sin(camera.rise);
  const isOnDisc = (height: number, radius: number) => {
    const { x, y, unit } = project(camera, foot, height);
    return Math.hypot(place.x - x, (place.y - y) / flatness) <= radius * unit;
  };
  const { heights, radii } = BODIES[letter];
  return heights.some((height, i) => {
    const [nextHeight, nextRadius] = [heights[i + 1] ?? height, radii[i + 1] ?? radii[i]];
    return Array.from({ length: STEPS }, (_, step) => step / STEPS).some((share) =>
      isOnDisc(height + (nextHeight - height) * share, radii[i] + (nextRadius - radii[i]) * share),
    );
  });
}

/** The sun stands low on the left. So high reaches the shadow of a piece on the one to its right, in squares. */
export const SHADOW_ON_NEIGHBOR: Record<PieceLetter, number> = {
  p: 0.22,
  r: 0.45,
  n: 0.6,
  b: 0.65,
  q: 0.95,
  k: 1.15,
};
