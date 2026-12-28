import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { King, type KingState } from './king';
import type { Frame } from './pose';

/** A movement whose time stands still until the test moves it */
class FakeAnimation {
  playState = 'running';
  currentTime = 0;
  private end!: { resolve: () => void; reject: (reason: Error) => void };
  readonly finished = new Promise<void>((resolve, reject) => (this.end = { resolve, reject }));

  constructor(
    readonly frames: Frame[],
    readonly options: KeyframeAnimationOptions,
  ) {}

  finish(): void {
    this.playState = 'finished';
    this.end.resolve();
  }
  cancel(): void {
    this.playState = 'idle';
    this.finished.catch(() => {});
    this.end.reject(new DOMException('', 'AbortError'));
  }
}

@Component({
  imports: [King],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button">
      <app-king
        [state]="state()"
        [arriving]="arriving()"
        [delay]="delay()"
        (settled)="settled = settled + 1"
      />
      <span>Win it back</span>
    </button>
  `,
})
class Page {
  readonly state = signal<KingState>('down');
  readonly arriving = signal(false);
  readonly delay = signal(0);
  settled = 0;
}

describe('King', () => {
  let fixture: ComponentFixture<Page>;
  let animations: FakeAnimation[];
  let wantsNoMotion: boolean;

  beforeEach(() => {
    animations = [];
    wantsNoMotion = false;
    // What a browser has and jsdom does not
    vi.stubGlobal('matchMedia', () => ({ matches: wantsNoMotion }));
    Element.prototype.animate = function (frames, options) {
      animations.push(new FakeAnimation(frames as Frame[], options as KeyframeAnimationOptions));
      return animations.at(-1) as unknown as Animation;
    };
    Element.prototype.getAnimations = () =>
      animations.filter(({ playState }) => playState === 'running') as unknown as Animation[];
    fixture = TestBed.createComponent(Page);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(Element.prototype, 'animate');
    Reflect.deleteProperty(Element.prototype, 'getAnimations');
  });

  const page = () => fixture.componentInstance;
  const element = () => fixture.nativeElement as HTMLElement;
  const resting = () => element().querySelector<SVGElement>('.body')!.style.transform;
  const angleOf = (transform: string) => Number(transform.match(/rotate\((.+)deg\)/)![1]);
  const pointAtTheButton = () =>
    element().querySelector('button')!.dispatchEvent(new Event('pointerenter'));

  async function show(state: KingState) {
    page().state.set(state);
    await fixture.whenStable();
  }
  async function finish() {
    animations.at(-1)!.finish();
    await new Promise((resolve) => setTimeout(resolve));
  }

  it('lies, leans and stands without a movement when it comes with the page', async () => {
    await show('down');
    expect(Math.abs(angleOf(resting()))).toBeGreaterThan(90);
    expect(animations).toEqual([]);
    expect(element().querySelector('app-king')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('gets up from where it lies, and says so once when it is still', async () => {
    await show('down');
    const lying = resting();
    await show('up');
    expect(animations).toHaveLength(1);
    expect(animations[0].frames[0].transform).toBe(lying);
    expect(animations[0].frames.at(-1)!.transform).toBe(resting());
    expect(angleOf(resting())).toBe(0);
    expect(page().settled).toBe(0);
    await finish();
    expect(page().settled).toBe(1);
  });

  it('stands on a plinth only when it stands for good', async () => {
    const isFirm = () => element().querySelector('app-king')!.classList.contains('firm');
    await show('up');
    expect(isFirm()).toBe(false);
    await show('firm');
    expect(isFirm()).toBe(true);
  });

  it('falls over in front of the visitor when a new loss comes in, after the time it has to wait', async () => {
    page().arriving.set(true);
    page().delay.set(400);
    await show('down');
    expect(angleOf(animations[0].frames[0].transform)).toBe(0);
    expect(animations[0].frames.at(-1)!.transform).toBe(resting());
    expect(animations[0].options.delay).toBe(400);
    await finish();
    expect(page().settled).toBe(1);
  });

  it('wobbles when it comes with the page and when somebody points at its button, but reports neither', async () => {
    await show('wobbling');
    expect(animations).toHaveLength(1);
    pointAtTheButton();
    expect(animations).toHaveLength(1);
    await finish();
    pointAtTheButton();
    expect(animations).toHaveLength(2);
    await finish();
    element().querySelector('button')!.focus();
    expect(animations).toHaveLength(3);
    await finish();
    expect(page().settled).toBe(0);
  });

  it.each<[string, KingState[], (angle: number) => boolean]>([
    ['in the middle of a wobble', ['wobbling'], (angle) => angle < -8],
    ['while it still gets up', ['down', 'up'], (angle) => angle < 50],
  ])('stands for good from where it leans %s', async (_, states, isThere) => {
    for (const state of states) await show(state);
    const { frames, options } = animations[0];
    const seen = frames.find(({ transform }) => isThere(angleOf(transform)))!;
    animations[0].currentTime = seen.offset * Number(options.duration);
    await show('firm');
    expect(angleOf(animations[1].frames[0].transform)).toBeCloseTo(angleOf(seen.transform));
    expect(angleOf(animations[1].frames.at(-1)!.transform)).toBe(0);
  });

  it('says nothing about a movement that the next change has interrupted', async () => {
    await show('down');
    await show('up');
    await show('wobbling');
    await new Promise((resolve) => setTimeout(resolve));
    expect(page().settled).toBe(0);
    await finish();
    expect(page().settled).toBe(1);
  });

  it('changes at once if the visitor wants no motion, and still says that it is done', async () => {
    wantsNoMotion = true;
    await show('down');
    await show('up');
    pointAtTheButton();
    expect(animations).toEqual([]);
    expect(angleOf(resting())).toBe(0);
    expect(page().settled).toBe(1);
  });
});
