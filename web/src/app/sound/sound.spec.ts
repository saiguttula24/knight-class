import { TestBed } from '@angular/core/testing';
import { LANDING } from '../king/movements';
import { SCORES, type SoundName } from './scores';
import { Sound } from './sound';
import { SoundButton } from './sound-button';

/** The parts of the Web Audio API that jsdom does not have. They only remember what happens to them. */
class FakeNode {
  /** The values to which the volume fades */
  readonly fades: number[] = [];
  readonly gain = {
    setValueAtTime: () => {},
    linearRampToValueAtTime: () => {},
    exponentialRampToValueAtTime: () => {},
    setTargetAtTime: (value: number) => this.fades.push(value),
  };

  constructor(
    readonly context: FakeContext,
    readonly options: { frequency?: number } = {},
  ) {}
  connect(next: FakeNode): FakeNode {
    if (next === this.context.destination) this.context.sounds.push(this);
    return next;
  }
  start(at: number) {
    this.context.strokes.push({ at, pitch: this.options.frequency });
  }
  stop() {}
}
class FakeContext {
  static all: FakeContext[] = [];
  readonly destination = new FakeNode(this);
  readonly sounds: FakeNode[] = [];
  readonly strokes: { at: number; pitch?: number }[] = [];
  readonly currentTime = 10;
  readonly sampleRate = 48000;
  state = 'suspended';

  constructor() {
    FakeContext.all.push(this);
  }
  resume(): Promise<void> {
    this.state = 'running';
    return Promise.resolve();
  }
  createBuffer = () => ({ copyToChannel: () => {} });
}
const NODES = ['GainNode', 'OscillatorNode', 'AudioBufferSourceNode', 'BiquadFilterNode'];

describe('Sound', () => {
  let isCalm: boolean;
  let vibrate: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    isCalm = false;
    FakeContext.all = [];
    localStorage.clear();
    vi.stubGlobal('AudioContext', FakeContext);
    for (const node of NODES) vi.stubGlobal(node, FakeNode);
    vi.stubGlobal('matchMedia', () => ({ matches: isCalm }));
    vibrate = vi.fn();
    Object.assign(navigator, { vibrate });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const tap = () => document.dispatchEvent(new Event('pointerup'));
  function play(name: SoundName, step?: number) {
    const sound = TestBed.inject(Sound);
    tap();
    sound.play(name, step);
    return FakeContext.all[0];
  }
  /** Milliseconds from now to every stroke */
  const times = ({ strokes }: FakeContext) =>
    strokes.map(({ at }) => Math.round((at - 10.005) * 1000));

  it('is on from the start, but silent until the visitor has touched the page', () => {
    const sound = TestBed.inject(Sound);
    expect(sound.isOn()).toBe(true);
    sound.play('move');
    expect(FakeContext.all).toEqual([]);
    tap();
    sound.play('move');
    expect(FakeContext.all).toHaveLength(1);
    expect(FakeContext.all[0].strokes.length).toBeGreaterThan(3);
  });

  it('can be turned off, and remembers it', () => {
    const context = play('stand');
    const before = context.strokes.length;
    TestBed.inject(Sound).toggle();
    expect(context.sounds[0].fades).toEqual([0]);
    TestBed.inject(Sound).play('move');
    expect(context.strokes).toHaveLength(before);

    TestBed.resetTestingModule();
    FakeContext.all = [];
    expect(TestBed.inject(Sound).isOn()).toBe(false);
    tap();
    expect(FakeContext.all).toEqual([]);
  });

  it('ends a sound that is still there when the same one begins again, and no other', () => {
    const { sounds } = play('move');
    play('capture');
    play('move');
    expect(sounds.map(({ fades }) => fades)).toEqual([[0], [], []]);
  });

  it('lets the king land in the moment of his picture', () => {
    expect(times(play('stand'))).toContain(LANDING);
  });

  it('does not wait for a movement that the visitor does not want to see', () => {
    isCalm = true;
    expect(Math.min(...times(play('stand')))).toBe(0);
  });

  it('has a tone for every stroke of every sound', () => {
    const strokes = Object.values(SCORES).flatMap((score) => score(1));
    for (const { at, pitch, volume } of strokes) {
      expect(at).toBeGreaterThanOrEqual(0);
      expect(pitch).toBeGreaterThan(100);
      expect(volume).toBeGreaterThan(0);
    }
  });

  it('climbs with every good move, and stays on the last stair after six', () => {
    const pitches = [1, 2, 3, 4, 5, 6].map((step) => SCORES.step(step)[0].pitch);
    expect(pitches).toEqual([...new Set(pitches)].sort((a, b) => a - b));
    expect(SCORES.step(9)).toEqual(SCORES.step(6));
  });

  it('vibrates for a moment with "stop", and with "stand" when the king lands', () => {
    play('move');
    expect(vibrate).not.toHaveBeenCalled();
    play('stop');
    play('stand');
    expect(vibrate.mock.calls.map(([pattern]) => pattern.slice(0, 2))).toEqual([
      [0, 0],
      [0, LANDING],
    ]);
  });

  it('does not disturb anybody if storage and sound are not available', () => {
    vi.stubGlobal('AudioContext', undefined);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('', 'SecurityError');
    });
    const sound = TestBed.inject(Sound);
    tap();
    sound.play('move');
    sound.toggle();
    expect(sound.isOn()).toBe(false);
  });

  it('has a button that says what it does', async () => {
    const fixture = TestBed.createComponent(SoundButton);
    await fixture.whenStable();
    const button = (fixture.nativeElement as HTMLElement).querySelector('button')!;
    expect(button.textContent.trim()).toBe('Turn the sound off');
    button.click();
    await fixture.whenStable();
    expect(button.textContent.trim()).toBe('Turn the sound on');
    expect(TestBed.inject(Sound).isOn()).toBe(false);
  });
});
