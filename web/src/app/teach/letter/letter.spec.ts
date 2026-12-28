import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import type { LetterState } from '../contract';
import { Letter } from './letter';

const WORDS = 'You will overlook the fork. I hope that I am wrong.';

/** A movement that goes on until the test ends it */
class FakeAnimation {
  rate = 1;
  isOver = false;
  private end!: () => void;
  readonly finished = new Promise<void>((resolve) => (this.end = resolve));

  updatePlaybackRate(rate: number): void {
    this.rate = rate;
  }
  finish(): void {
    this.isOver = true;
    this.end();
  }
}

@Component({
  imports: [Letter],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (isThere()) {
      <app-letter
        [state]="state()"
        [words]="words"
        number="7F3A 91C2"
        signedAt="28 December 2026, 17:04"
        (settled)="settled.push($event)"
      />
    }
  `,
})
class Page {
  readonly state = signal<LetterState>('hidden');
  readonly isThere = signal(true);
  readonly words = WORDS;
  readonly settled: LetterState[] = [];
}

describe('Letter', () => {
  let fixture: ComponentFixture<Page>;
  let animations: FakeAnimation[];
  let wantsNoMotion: boolean;

  beforeEach(() => {
    animations = [];
    wantsNoMotion = false;
    // What a browser has and jsdom does not: here every movement is one animation.
    vi.stubGlobal('matchMedia', () => ({ matches: wantsNoMotion }));
    Element.prototype.getAnimations = function () {
      const isMoving = this.hasAttribute('data-movement');
      if (isMoving && (animations.at(-1)?.isOver ?? true)) animations.push(new FakeAnimation());
      return animations.filter(({ isOver }) => !isOver) as unknown as Animation[];
    };
    fixture = TestBed.createComponent(Page);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(Element.prototype, 'getAnimations');
  });

  const page = () => fixture.componentInstance;
  const letter = () => (fixture.nativeElement as HTMLElement).querySelector('app-letter')!;
  const pose = () => letter().getAttribute('data-pose');
  const isMoving = () => letter().hasAttribute('data-movement');
  const name = () => letter().querySelector('[role=img]')!.getAttribute('aria-label')!;
  const said = () => letter().querySelector('[aria-live]')!.textContent.trim();

  async function show(state: LetterState) {
    page().state.set(state);
    await fixture.whenStable();
  }
  async function finish() {
    animations.at(-1)!.finish();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }

  it.each<LetterState>(['hidden', 'sealed', 'open'])(
    'lies there %s without a movement if it comes with the page',
    async (state) => {
      await show(state);
      expect(pose()).toBe(state);
      expect(isMoving()).toBe(false);
      expect(page().settled).toEqual([]);
    },
  );

  it('has its words nowhere in the page before it opens', async () => {
    const hasWords = () => /overlook|fork|wrong/i.test(letter().outerHTML);
    await show('hidden');
    expect(hasWords()).toBe(false);
    await show('sealed');
    expect(isMoving()).toBe(true);
    expect(hasWords()).toBe(false);
    await finish();
    expect(hasWords()).toBe(false);
    await show('open');
    expect(hasWords()).toBe(true);
  });

  it('says what lies there, and the number only once it is sealed', async () => {
    await show('hidden');
    expect(name()).not.toContain('7F3A');
    expect(letter().textContent).not.toContain('7F3A');
    await show('sealed');
    expect(name()).toBe('A sealed envelope, number 7F3A 91C2');
    expect(letter().textContent).toContain('7F3A 91C2');
  });

  it('reports every state when nothing moves any more', async () => {
    await show('hidden');
    await show('sealed');
    expect(page().settled).toEqual([]);
    await finish();
    expect(page().settled).toEqual(['sealed']);
    expect(isMoving()).toBe(false);
    await show('open');
    await finish();
    expect(page().settled).toEqual(['sealed', 'open']);
  });

  it('announces the words when they can be read', async () => {
    await show('sealed');
    await show('open');
    expect(said()).toBe('');
    await finish();
    expect(said()).toBe(`${WORDS} 28 December 2026, 17:04`);
  });

  it('hurries and opens if that is wanted while it is still being sealed', async () => {
    await show('hidden');
    await show('sealed');
    await show('open');
    expect(pose()).toBe('sealed');
    expect(animations[0].rate).toBeGreaterThan(1);
    await finish();
    expect(pose()).toBe('open');
    await finish();
    expect(isMoving()).toBe(false);
    expect(page().settled).toEqual(['open']);
  });

  it('takes the words away again for a new note', async () => {
    await show('open');
    await show('hidden');
    expect(letter().outerHTML).not.toContain(WORDS);
    await finish();
    expect(page().settled).toEqual(['hidden']);
  });

  it('changes at once for people who want no motion, and still reports it', async () => {
    wantsNoMotion = true;
    await show('hidden');
    await show('open');
    expect(pose()).toBe('open');
    expect(said()).toContain(WORDS);
    expect(animations).toEqual([]);
    expect(page().settled).toEqual(['open']);
  });

  it('stops and says nothing more if it leaves the page on its way', async () => {
    await show('hidden');
    await show('sealed');
    await show('open');
    page().isThere.set(false);
    await fixture.whenStable();
    await finish();
    expect(page().settled).toEqual([]);
    expect(animations).toHaveLength(1);
  });
});
