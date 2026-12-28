import { DestroyRef, DOCUMENT, inject, Injectable, signal } from '@angular/core';
import { CRASH, isCalm, LANDING } from '../king/movements';
import { SCORES, type SoundName } from './scores';
import { strike } from './wood';

export type { SoundName } from './scores';

/** All sounds together: quiet enough for a bus */
export const VOLUME = 0.3;
const KEY = 'sound';
const TAPS = ['pointerup', 'touchend', 'click', 'keydown'];

/** These sounds lead up to the moment when the king hits the ground, in milliseconds. */
const MOMENTS: Partial<Record<SoundName, number>> = { stand: LANDING, fall: CRASH };
/** Milliseconds of a very short vibration, on phones that can */
const BUZZES: Partial<Record<SoundName, number>> = { stop: 18, stand: 28 };

/**
 * The sounds of the page: wood on wood, made in the browser. They are on from the start, but browsers allow
 * the first one only after the visitor has touched the page.
 */
@Injectable({ providedIn: 'root' })
export class Sound {
  private readonly choice = signal(readChoice() !== 'off');
  readonly isOn = this.choice.asReadonly();

  private context?: AudioContext;
  private readonly playing = new Map<SoundName, GainNode>();

  constructor() {
    const end = new AbortController();
    const options = { capture: true, passive: true, signal: end.signal };
    const page = inject(DOCUMENT);
    for (const tap of TAPS) page.addEventListener(tap, () => this.wake(), options);
    inject(DestroyRef).onDestroy(() => end.abort());
  }

  toggle(): void {
    this.choice.update((isOn) => !isOn);
    saveChoice(this.isOn() ? 'on' : 'off');
    if (this.isOn()) return this.wake();
    for (const name of this.playing.keys()) this.stop(name);
  }

  /**
   * Call it in the moment when the king begins to move: 'stand' and 'fall' wait by themselves until it hits
   * the ground. The step, from 1 to 6, is for 'step' only.
   */
  play(name: SoundName, step = 1): void {
    if (!this.context || !this.isOn()) return;
    this.stop(name);
    const out = new GainNode(this.context, { gain: VOLUME });
    out.connect(this.context.destination);
    this.playing.set(name, out);

    // Without movements there is nothing to wait for.
    const moment = MOMENTS[name] ?? 0;
    const skipped = isCalm() ? moment : 0;
    const start = this.context.currentTime + 0.005;
    for (const stroke of SCORES[name](step)) {
      const at = stroke.at - skipped;
      if (at >= 0) strike(this.context, out, stroke, start + at / 1000);
    }
    const buzz = BUZZES[name];
    if (buzz) navigator.vibrate?.([0, moment - skipped, buzz]);
  }

  /** Two of the same at once would be a noise. */
  private stop(name: SoundName): void {
    this.playing.get(name)?.gain.setTargetAtTime(0, this.context!.currentTime, 0.008);
    this.playing.delete(name);
  }

  private wake(): void {
    if (!this.isOn()) return;
    try {
      this.context ??= new AudioContext();
      if (this.context.state !== 'running') this.context.resume().catch(() => {});
    } catch {
      // This device has no sound. Everything else works without it.
    }
  }
}

function readChoice(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function saveChoice(choice: 'on' | 'off'): void {
  try {
    localStorage.setItem(KEY, choice);
  } catch {
    // The choice is good for this visit only.
  }
}
