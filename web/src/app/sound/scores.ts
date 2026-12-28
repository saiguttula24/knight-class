import { FALL, RISE, WOBBLE } from '../king/movements';
import { LYING } from '../king/rocking';
import type { Stroke } from './wood';

/** Every move has one sound: 'capture' and 'check' contain the knock of the piece. */
export type SoundName =
  'move' | 'capture' | 'check' | 'step' | 'stop' | 'stand' | 'wobble' | 'fall';

const block = (at: number, pitch: number, volume: number, ring = 0.08): Stroke => ({
  at,
  wood: 'block',
  pitch,
  volume,
  ring,
});
const bar = (at: number, pitch: number, volume: number, ring: number): Stroke => ({
  at,
  wood: 'bar',
  pitch,
  volume,
  ring,
});

/** Tones in Hertz. All sounds live in G major, so they get along with each other. */
const [G3, B3, D4, G4, A4, B4] = [196, 246.9, 293.7, 392, 440, 493.9];
const [D5, E5, G5, A5, D6] = [587.3, 659.3, 784, 880, 1174.7];

/** Six good moves climb to the highest tone of the chord on which the king stands up. */
const STAIRS = [G4, A4, B4, D5, E5, G5];
const CHORD = [G3, D4, B4, D5, G5];

/** A fast knock is loud. 500 degrees per second is the crash of a falling king. */
const loudness = (speed: number) => Math.min(1, speed / 500);

/** What is struck when. The sounds of the king hang on the knocks of its movement. */
export const SCORES: Record<SoundName, (step: number) => Stroke[]> = {
  move: () => [block(0, 400, 0.5)],
  capture: () => [block(0, 690, 0.5, 0.05), block(64, 370, 0.72)],
  check: () => [block(0, 400, 0.42), bar(30, A5, 0.2, 0.22), bar(105, D6, 0.24, 0.4)],
  step: (step) => [bar(0, STAIRS[Math.min(Math.max(step, 1), 6) - 1], 0.27, 0.45)],
  stop: () => [bar(0, D4, 0.4, 0.26), bar(150, B3, 0.36, 0.4)],
  stand: () => {
    const [stomp, ...landing] = RISE.knocks;
    return [
      block(stomp.at, 300, 0.25),
      ...landing.map(({ at, speed }) => block(at, 260, 0.85 * loudness(speed), 0.12)),
      ...landing.map(({ at }, i) => bar(at, CHORD[i], 0.4 - i * 0.04, 1.6 - i * 0.15)),
    ];
  },
  wobble: () =>
    WOBBLE.knocks.map(({ at, speed }, i) => block(at, i % 2 ? 330 : 290, 1.2 * loudness(speed))),
  fall: () =>
    FALL.knocks.map(({ at, speed, tilt }) =>
      block(at, tilt === LYING ? 460 : 300, 0.62 * loudness(speed), 0.1),
    ),
};
