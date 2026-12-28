import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { Chess } from 'chess.js';
import type { View } from '../contract';
import { cameraAt, project } from './camera';
import { middleOf } from './drawing';
import { Table } from './table';

const START = new Chess().fen();
const PROMOTION = '3r3k/4P3/8/8/8/8/8/K7 w - - 0 1';
const WIDTH = 1000;

/** A page that plays every move, or refuses it. */
@Component({
  imports: [Table],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-table
      [fen]="fen()"
      [view]="view()"
      [movable]="movable()"
      [guide]="guide()"
      [links]="links()"
      (moved)="play($event)"
    />
  `,
})
class Page {
  readonly fen = signal(START);
  readonly view = signal<View>('3d');
  readonly movable = signal(true);
  readonly guide = signal<string | undefined>(undefined);
  readonly links = signal<[string, string][]>([]);
  readonly moves: string[] = [];
  isAccepting = true;

  play(uci: string): void {
    this.moves.push(uci);
    if (!this.isAccepting) return;
    const chess = new Chess(this.fen());
    chess.move(uci);
    this.fen.set(chess.fen());
  }
}

describe('Table', () => {
  let fixture: ComponentFixture<Page>;
  let page: Page;
  let element: HTMLElement;
  let asked: string[];
  /** Pictures whose address contains this never arrive. */
  let missing: string | undefined;

  beforeEach(async () => {
    // What a browser has and jsdom does not
    HTMLElement.prototype.setPointerCapture = () => {};
    window.matchMedia = () => ({ matches: true }) as MediaQueryList;
    asked = [];
    missing = undefined;
    HTMLImageElement.prototype.decode = function () {
      asked.push(this.src.split('/').at(-1)!);
      return missing && this.src.includes(missing) ? new Promise(() => {}) : Promise.resolve();
    };
    fixture = TestBed.createComponent(Page);
    page = fixture.componentInstance;
    element = fixture.nativeElement;
    await settle();
    frame().getBoundingClientRect = () => new DOMRect(0, 0, WIDTH, WIDTH);
  });

  /** Loading pictures takes a few rounds. */
  async function settle() {
    for (let round = 0; round < 4; round++) await fixture.whenStable();
  }
  const frame = () => element.querySelector<HTMLElement>('.frame')!;
  const button = (square: string) => element.querySelector<HTMLElement>(`[data-square=${square}]`)!;
  const promotions = () => [...element.querySelectorAll<HTMLElement>('app-promotion button')];
  const targets = () =>
    [...element.querySelectorAll<HTMLElement>('.step, .capture')]
      .map((e) => e.dataset['square'])
      .sort();
  const announcement = () => element.querySelector('[aria-live]')!.textContent;
  const solids = () =>
    [...element.querySelectorAll<HTMLImageElement>('.solid img')].map(({ src }) =>
      src.split('/').at(-1)!.replace('.webp', ''),
    );

  /** Where a square, or something that high above it, is on the screen */
  function placeOf(square: string, height = 0) {
    const camera = cameraAt(page.view() === '2d' ? 1 : 0);
    const { x, y } = project(camera, middleOf(square), height);
    return { clientX: (x / 100) * WIDTH, clientY: (y / 100) * WIDTH };
  }
  async function click(square: string, height = 0) {
    const init = { ...placeOf(square, height), pointerId: 1, isPrimary: true, bubbles: true };
    for (const type of ['pointerdown', 'pointerup', 'click']) {
      frame().dispatchEvent(new PointerEvent(type, { ...init, detail: 1 }));
      await settle();
    }
  }
  async function press(...keys: string[]) {
    for (const key of keys) {
      const target = document.activeElement as HTMLElement;
      target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      if (key === 'Enter') target.click();
      await settle();
    }
  }
  /** Takes a piece at some height, moves the hand as far as from one square to the other, and lets go. */
  async function drag(from: string, to: string, height = 0, end = 'pointerup') {
    const [start, foot, goal] = [placeOf(from, height), placeOf(from), placeOf(to)];
    const send = async (type: string, x = 0, y = 0) => {
      const place = { clientX: start.clientX + x, clientY: start.clientY + y };
      frame().dispatchEvent(
        new PointerEvent(type, { ...place, pointerId: 1, isPrimary: true, bubbles: true }),
      );
      await settle();
    };
    const way = [goal.clientX - foot.clientX, goal.clientY - foot.clientY] as const;
    await send('pointerdown');
    await send('pointermove', ...way);
    await send(end, ...way);
  }

  // In 3D the king covers the foot of the pawn behind it, but the head of the pawn can be seen.
  for (const [view, head] of [
    ['3d', 0.84],
    ['2d', 0],
  ] as const) {
    describe(`in ${view}`, () => {
      beforeEach(async () => {
        page.view.set(view);
        await settle();
      });

      it('shows where a piece can go and plays the move', async () => {
        await click('g1');
        expect(targets()).toEqual(['f3', 'h3']);
        await click('f3');
        expect(page.moves).toEqual(['g1f3']);
        expect(targets()).toEqual([]);
      });

      it('changes to another piece, and puts it down with a second click', async () => {
        await click('g1');
        await click('e2', head);
        expect(targets()).toEqual(['e3', 'e4']);
        await click('e2', head);
        expect(targets()).toEqual([]);
      });

      it('plays only legal moves, and only when the pupil is asked', async () => {
        await click('g1');
        await click('g5');
        await drag('e2', 'e5', head);
        await drag('e2', 'e4', head, 'pointercancel');
        page.movable.set(false);
        await settle();
        await drag('e2', 'e4', head);
        expect(page.moves).toEqual([]);
      });

      it('plays the move where the piece is let go', async () => {
        await drag('e2', 'e4', head);
        expect(page.moves).toEqual(['e2e4']);
      });
    });
  }

  it('takes a click on a body in 3D for the piece, and a second one for the square behind it', async () => {
    page.fen.set('4k3/8/8/8/8/8/8/4K3 w - - 0 1');
    await settle();
    await click('e2');
    expect(button('e1').getAttribute('aria-pressed')).toBe('true');
    await click('e2');
    expect(page.moves).toEqual(['e1e2']);
  });

  it('plays to the middle of a square in 3D that the head of another own piece covers', async () => {
    page.fen.set('4k3/8/8/8/8/5N2/8/2B1K3 w - - 0 1');
    await settle();
    await click('c1');
    await click('f3', 0.5);
    expect(button('f3').getAttribute('aria-pressed')).toBe('true');
    await click('c1');
    await click('f4');
    expect(page.moves).toEqual(['c1f4']);
  });

  it('keeps the position until the page changes it', async () => {
    page.isAccepting = false;
    await drag('e2', 'e4', 0.84);
    expect(page.moves).toEqual(['e2e4']);
    expect(button('e2').getAttribute('aria-label')).toBe('e2, white pawn');
    expect(element.querySelector('.dragged')).toBeNull();
  });

  describe('with the keyboard', () => {
    it('walks over the squares, picks a piece up and puts it down', async () => {
      button('e4').focus();
      await press('ArrowDown', 'ArrowDown', 'Enter');
      expect(targets()).toEqual(['e3', 'e4']);
      await press('ArrowUp', 'ArrowUp', 'Enter');
      expect(page.moves).toEqual(['e2e4']);
      expect(document.activeElement).toBe(button('e4'));
    });

    it('begins on the square to which the board leads', async () => {
      page.guide.set('g1f3');
      await settle();
      expect(element.querySelectorAll('.square[tabindex="0"]')).toHaveLength(1);
      button('g1').focus();
      await press('Enter');
      expect(element.querySelector<HTMLElement>('.glow')!.dataset['square']).toBe('f3');
      await press('Escape');
      expect(targets()).toEqual([]);
    });
  });

  describe('promotion', () => {
    beforeEach(async () => {
      page.fen.set(PROMOTION);
      await settle();
    });

    it('asks for the piece before it plays the move', async () => {
      await click('e7');
      await click('d8');
      expect(page.moves).toEqual([]);
      promotions()[1].click();
      await settle();
      expect(page.moves).toEqual(['e7d8n']);
      expect(promotions()).toEqual([]);
    });

    it('works with the keyboard and gives the focus back', async () => {
      button('e7').focus();
      await press('Enter', 'ArrowUp', 'Enter');
      expect(document.activeElement).toBe(promotions()[0]);
      await press('Escape');
      expect(page.moves).toEqual([]);
      expect(document.activeElement).toBe(button('e7'));
    });
  });

  describe('its pictures', () => {
    it('loads those of the position first, then those of the other view and of the next moves', () => {
      const first = asked.slice(0, asked.indexOf('top-dawn.jpg'));
      expect(first).toContain('board.webp');
      expect(first).toContain('wk-e1.webp');
      expect(first).not.toContain('wn-f3.webp');
      expect(asked).toContain('wn-f3.webp');
      expect(asked).not.toContain('wk-e4.webp');
    });

    it('keeps the picture of a piece until the one for its new square is there', async () => {
      missing = 'wp-e5';
      page.fen.set(START.replace('PPPPPPPP', 'PPPP1PPP').replace('8/8/8/8', '8/4P3/8/8'));
      await settle();
      expect(solids()).toHaveLength(32);
      expect(solids()).toContain('wp-e2');
      expect(solids()).not.toContain('wp-e5');
    });

    it('stays in one view until everything for the other one is there', async () => {
      missing = 'bq-';
      page.view.set('2d');
      await settle();
      page.fen.set('q3k3/8/8/8/8/8/8/4K3 w - - 0 1');
      page.view.set('3d');
      await settle();
      expect(frame().classList).toContain('flat-view');
    });
  });

  it('draws one circle around every square that belongs together', async () => {
    page.links.set([
      ['e7', 'g8'],
      ['e7', 'g6'],
    ]);
    await settle();
    expect(element.querySelectorAll('.links:not(.edge) circle')).toHaveLength(3);
    expect(element.querySelectorAll('.links:not(.edge) path')).toHaveLength(2);
  });

  describe('for a screen reader', () => {
    it('describes the position in words', async () => {
      page.fen.set('6k1/8/8/8/8/8/7P/R4RK1 b - - 0 1');
      await settle();
      const grid = element.querySelector('[role=grid]')!;
      const description = document.getElementById(grid.getAttribute('aria-describedby')!);
      expect(description?.textContent).toBe(
        'White: king g1, rooks a1 and f1, pawn h2. Black: king g8. Black to move.',
      );
    });

    it('says which move was made', async () => {
      await drag('e2', 'e4', 0.84);
      await vi.waitFor(() => expect(announcement()).toBe("White's move: The pawn goes to e4."));
    });
  });
});
