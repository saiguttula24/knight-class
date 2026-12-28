import type { Spot } from '../../board/geometry';

/** A place in the picture, in percent of its width and height */
export interface Place {
  x: number;
  y: number;
  /** The width of one square there, in percent */
  unit: number;
}

/** From where the board is seen. The lengths count in squares. */
export interface Camera {
  /** The angle above the board, in radians */
  rise: number;
  /** One divided by the distance. 0 is infinitely far away: everything has the same size. */
  nearness: number;
  /** The width of one square in the middle of the picture, in percent */
  zoom: number;
  /** The place in the picture and the point above the board that lie on each other */
  center: Spot;
  target: { height: number; toViewer: number };
}

/** The camera with which the pictures in public/teach/table were taken */
const SOLID: Camera = {
  rise: Math.atan2(21.9, 15.55),
  nearness: 1 / Math.hypot(21.9, 15.55),
  zoom: 50 / Math.tan((10.9 * Math.PI) / 180) / Math.hypot(21.9, 15.55),
  center: { x: 50, y: 50 },
  target: { height: 0.1, toViewer: 0.05 },
};
/** The board from above, frame included, takes this share of the width. */
const FLAT_WIDTH = 92;
/** The slab of stone is wider than the 8 squares on it. */
const SLAB = 8.8;
const FLAT: Camera = {
  rise: Math.PI / 2,
  nearness: 0,
  zoom: FLAT_WIDTH / SLAB,
  center: { x: 50, y: 49.5 },
  target: { height: 0, toViewer: 0 },
};

/** The width of one square on the flat board that the camera lays on the stone, in percent of the picture */
export const STONE_UNIT = FLAT.zoom;

const between = (from: number, to: number, share: number) => from + (to - from) * share;

/** 0 is the view in 3D, 1 the one from above, and in between the camera is on its way. */
export function cameraAt(share: number): Camera {
  const way = (part: (camera: Camera) => number) => between(part(SOLID), part(FLAT), share);
  return {
    rise: way(({ rise }) => rise),
    nearness: way(({ nearness }) => nearness),
    zoom: way(({ zoom }) => zoom),
    center: { x: way(({ center }) => center.x), y: way(({ center }) => center.y) },
    target: {
      height: way(({ target }) => target.height),
      toViewer: way(({ target }) => target.toViewer),
    },
  };
}

/** Where a point of the board appears. The board goes from 0 to 8, and `height` counts in squares above it. */
export function project(camera: Camera, { x, y }: Spot, height = 0): Place {
  const [sin, cos] = [Math.sin(camera.rise), Math.cos(camera.rise)];
  const up = height - camera.target.height;
  const toViewer = y - 4 - camera.target.toViewer;
  const unit = camera.zoom / (1 - camera.nearness * (up * sin + toViewer * cos));
  return {
    x: camera.center.x + (x - 4) * unit,
    y: camera.center.y + (toViewer * sin - up * cos) * unit,
    unit,
  };
}

/** The point of the board that appears at a place of the picture */
export function unproject(camera: Camera, place: Spot): Spot {
  const [sin, cos] = [Math.sin(camera.rise), Math.cos(camera.rise)];
  const up = -camera.target.height;
  const down = (place.y - camera.center.y) / camera.zoom;
  const toViewer =
    (down * (1 - camera.nearness * up * sin) + up * cos) / (sin + down * camera.nearness * cos);
  const unit = camera.zoom / (1 - camera.nearness * (up * sin + toViewer * cos));
  return {
    x: 4 + (place.x - camera.center.x) / unit,
    y: 4 + camera.target.toViewer + toViewer,
  };
}

/** Puts a flat element, as wide as the picture and with the board in its middle, on the board that the camera sees. */
export function layOnBoard({ rise, nearness, zoom, center, target }: Camera): string {
  const place = `translate(${(center.x - 50).toFixed(4)}cqi, ${(center.y - 50).toFixed(4)}cqi)`;
  if (nearness === 0) return place;
  const [sin, cos] = [Math.sin(rise), Math.cos(rise)];
  const size = (squares: number) => `${(squares * STONE_UNIT).toFixed(4)}cqi`;
  const down = target.height * cos - target.toViewer * sin;
  const near = -target.height * sin - target.toViewer * cos;
  return [
    place,
    `scale(${(zoom / STONE_UNIT).toFixed(5)})`,
    `perspective(${size(1 / nearness)})`,
    `translate3d(0, ${size(down)}, ${size(near)})`,
    `rotateX(${(Math.PI / 2 - rise).toFixed(5)}rad)`,
  ].join(' ');
}
