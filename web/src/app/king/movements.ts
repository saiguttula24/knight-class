import { LYING, swing, type Swing } from './rocking';

/** Some visitors do not want movements. */
export const isCalm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const knockAt = ({ knocks }: Swing, tilt: number) =>
  knocks.find((knock) => knock.tilt === tilt)!.at;

/** Holds the king while it leans slowly to another tilt, and lets it go there. */
const lean = (from: number, to: number, time: number) => (at: number) => {
  const push = (4 * (to - from)) / (time / 1000) ** 2;
  if (at <= time / 2) return push;
  return at <= time ? -push : undefined;
};

/** It lifts its foot, stomps, and the stomp throws it up and just over the balance. */
export const RISE = swing({ tilt: LYING, kick: -424, held: lean(LYING, LYING + 11, 140) });
/** The moment when a king that gets up is back on its foot */
export const LANDING = knockAt(RISE, 0);

/** Past this tilt a king falls over by itself. */
const BALANCE = 49;
/** It stands for a moment, sways a little to the wrong side and tips over. */
const tipOver = swing({
  tilt: 0,
  bounce: 0.4,
  held: (at, tilt) => {
    if (at <= 300) return 0;
    if (at <= 340) return -2000;
    return tilt < BALANCE ? 900 : undefined;
  },
});
/** The moment when the crown of a falling king hits the ground */
export const CRASH = knockAt(tipOver, LYING);
const SLIDE = 380;
/** The same, and after the crash it slides to rest. */
export const FALL: Swing = {
  tilts: Array.from({ length: CRASH + SLIDE + 1 }, (_, at) => tipOver.tilts[at] ?? LYING),
  knocks: tipOver.knocks,
  slide: (at) => 9 * (1 - Math.max(0, at - CRASH) / SLIDE) ** 2,
};

/** A king that gets up next to a falling one waits this long: the crash of the other one throws it up. */
export const AFTER_A_FALL = CRASH - knockAt(RISE, LYING);

/** It lifts its head, but it cannot get up alone. */
export const STIR = swing({ tilt: LYING, bounce: 0.4, held: lean(LYING, LYING - 14, 320) });

const BREATH = 17;
const DROP = knockAt(swing({ tilt: BREATH }), 0);
/** It leans out as if it took a breath, and stomps. It lands in the same moment as a king that gets up. */
export const stomp = (tilt: number): Swing =>
  swing({ tilt, held: lean(tilt, BREATH, LANDING - DROP) });

/** Slow swings from side to side. At the end of the last one the king holds its breath instead of coming to rest. */
const sway = { gravity: 520, bounce: 0.965, holdsAt: 7.5 };
/** A king that stands upright begins to wobble. */
export const FIRST_WOBBLE = swing({ ...sway, tilt: 0, speed: -104 });
/** The tilt of a wobbling king at rest */
export const TILTED = FIRST_WOBBLE.tilts.at(-1)!;
/** From this rest it tips back, and the first knock gives it the swing. */
export const WOBBLE = swing({ ...sway, tilt: TILTED, kick: -104 });
