/** One stroke on a piece of wood */
export interface Stroke {
  /** Milliseconds from the beginning of the sound */
  at: number;
  /** block: a piece that lands on a board. bar: a plate of a marimba, which is free to swing. */
  wood: 'block' | 'bar';
  /** The lowest tone in Hertz */
  pitch: number;
  volume: number;
  /** Seconds until the lowest tone is gone */
  ring: number;
}

/** A tone above the lowest one: how much higher it is, how loud, and how much of the ring it lasts */
type Tone = [height: number, volume: number, ring: number];

/** What makes the wood sound like wood: the tones of a block do not fit together, those of a bar do. */
const TONES: Record<Stroke['wood'], Tone[]> = {
  block: [
    [0.46, 0.55, 0.9],
    [1, 1, 1],
    [2.27, 0.6, 0.65],
    [3.86, 0.34, 0.4],
    [6.1, 0.16, 0.25],
  ],
  bar: [
    [1, 1, 1],
    [2, 0.2, 0.5],
    [3.98, 0.32, 0.28],
    [9.6, 0.09, 0.08],
  ],
};
/** The breath of noise in the moment when wood touches wood: its color in Hertz, its volume, and its seconds */
const BREATH: Record<Stroke['wood'], { color: number; volume: number; ring: number }> = {
  block: { color: 2200, volume: 0.45, ring: 0.02 },
  bar: { color: 900, volume: 0.3, ring: 0.035 },
};
/** Seconds. A stroke that begins faster than this clicks. */
const ATTACK = 0.0015;
/** The part of the volume that is left when a tone is cut off: nobody can hear the end. */
const GONE = 0.001;

/** No two strokes on real wood are the same. */
const about = (value: number, spread: number) => value * (1 + (Math.random() * 2 - 1) * spread);

function noise(context: BaseAudioContext, seconds: number): AudioBuffer {
  const length = Math.ceil(context.sampleRate * seconds);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  buffer.copyToChannel(
    Float32Array.from({ length }, () => Math.random() * 2 - 1),
    0,
  );
  return buffer;
}

/** A volume that is there at once and dies away, without a click at the end */
function dying(context: BaseAudioContext, loud: number, start: number, end: number): GainNode {
  const node = new GainNode(context);
  node.gain.setValueAtTime(0, start);
  node.gain.linearRampToValueAtTime(loud, start + ATTACK);
  node.gain.exponentialRampToValueAtTime(loud * GONE, end - ATTACK);
  node.gain.linearRampToValueAtTime(0, end);
  return node;
}

/** Strikes the wood once. The start is in the seconds of the context. */
export function strike(
  context: BaseAudioContext,
  out: AudioNode,
  stroke: Stroke,
  start: number,
): void {
  const { wood, volume, ring } = stroke;
  const pitch = about(stroke.pitch, wood === 'block' ? 0.03 : 0.002);
  for (const [height, loud, lasts] of TONES[wood]) {
    const end = start + ring * lasts;
    const tone = new OscillatorNode(context, { frequency: pitch * height });
    tone.connect(dying(context, about(volume * loud, 0.12), start, end)).connect(out);
    tone.start(start);
    tone.stop(end);
  }
  const breath = BREATH[wood];
  const end = start + breath.ring;
  const color = { type: 'bandpass', frequency: breath.color, Q: 0.8 } as const;
  const air = new AudioBufferSourceNode(context, { buffer: noise(context, breath.ring) });
  air
    .connect(new BiquadFilterNode(context, color))
    .connect(dying(context, volume * breath.volume, start, end))
    .connect(out);
  air.start(start);
}
