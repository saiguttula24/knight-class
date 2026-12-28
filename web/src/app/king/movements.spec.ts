import { SHAPES } from '../pieces/shapes';
import {
  AFTER_A_FALL,
  FALL,
  FIRST_WOBBLE,
  LANDING,
  RISE,
  STIR,
  stomp,
  TILTED,
  WOBBLE,
} from './movements';
import { type Frame, framesOf, placeOf } from './pose';
import { LYING, type Swing } from './rocking';

const STRAIGHT = placeOf(0);
const lengthOf = ({ tilts }: Swing) => tilts.length - 1;
const landingOf = ({ knocks }: Swing) => knocks.find(({ tilt }) => tilt === 0)!.at;

/** Many points of the drawn king, measured from the middle of its foot. The path has only absolute M, L and C commands. */
const outline = [...SHAPES.k.outline.matchAll(/[MLC]([^MLCZ]+)/g)]
  .map(([, numbers]) => numbers.split(/[ ,]+/).map(Number))
  .flatMap((curve, i, all) => {
    const start = all[i - 1]?.slice(-2) ?? curve;
    return Array.from({ length: 20 }, (_, step) => pointOn([...start, ...curve], (step + 1) / 20));
  })
  .map(([x, y]) => [x - 50, 89 - y]);

/** A point of a line or a curve, found by drawing lines between its handles again and again */
function pointOn(handles: number[], share: number): number[] {
  if (handles.length === 2) return handles;
  const next = handles.slice(2).map((n, i) => handles[i] + (n - handles[i]) * share);
  return pointOn(next, share);
}

/** How far the lowest point of the drawn king is above the ground */
function gap({ transform }: Keyframe): number {
  const [, down, angle] = String(transform)
    .match(/-?[\d.]+/g)!
    .map(Number);
  const [sin, cos] = [Math.sin((angle * Math.PI) / 180), Math.cos((angle * Math.PI) / 180)];
  return Math.min(...outline.map(([x, y]) => y * cos - x * sin)) - down;
}

describe('the movements of the king', () => {
  const swings = { RISE, FALL, STIR, FIRST_WOBBLE, WOBBLE, stomp: stomp(TILTED) };

  it.each(Object.entries(swings))('%s stays on the ground in every picture', (_, swing) => {
    for (const frame of framesOf(swing, STRAIGHT)) expect(Math.abs(gap(frame))).toBeLessThan(0.2);
  });

  it('gets up in less than a second: past the middle, back, and still', () => {
    expect(RISE.tilts[0]).toBe(LYING);
    expect(Math.min(...RISE.tilts)).toBeLessThan(-5);
    expect(RISE.tilts.at(-1)).toBe(0);
    expect(lengthOf(RISE)).toBeLessThan(1000);
  });

  it('lands in the same moment from the ground and from every tilt of a wobble, so one sound fits', () => {
    for (const tilt of [0, 3, TILTED, 12]) {
      expect(Math.abs(landingOf(stomp(tilt)) - LANDING)).toBeLessThan(5);
    }
  });

  it('wobbles for four seconds at most and ends leaning to its own side', () => {
    expect(TILTED).toBeGreaterThan(5);
    for (const swing of [FIRST_WOBBLE, WOBBLE]) {
      expect(lengthOf(swing)).toBeLessThan(4000);
      expect(swing.tilts.at(-1)).toBeCloseTo(TILTED);
    }
  });

  it('gets up next to a falling king and lands when the other one lies still', () => {
    const landing = AFTER_A_FALL + LANDING;
    expect(landing).toBeGreaterThan(lengthOf(FALL));
    expect(landing).toBeLessThan(lengthOf(FALL) + 200);
  });
});

describe('placeOf', () => {
  const places = Array.from({ length: 20 }, (_, seed) => placeOf(seed));

  it('lets twenty kings lie in twenty ways, on both sides', () => {
    expect(new Set(places.map(({ side, x, turn }) => `${side} ${x} ${turn}`)).size).toBe(20);
    const onTheRight = places.filter(({ side }) => side === 1).length;
    expect(onTheRight).toBeGreaterThan(6);
    expect(onTheRight).toBeLessThan(14);
  });

  it('always gives the same place for the same number', () => {
    expect(placeOf(7)).toEqual(placeOf(7));
  });
});
