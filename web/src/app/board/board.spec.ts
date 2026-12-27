import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { Chess } from 'chess.js';
import type { Color } from '../../../../api/src/contract';
import { Board } from './board';

const START = new Chess().fen();
const PROMOTION = '3r3k/4P3/8/8/8/8/8/K7 w - - 0 1';
const SQUARE = 100;

/** A page that plays every move, or refuses it. */
@Component({
  imports: [Board],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-board
      [fen]="fen()"
      [orientation]="orientation()"
      [movable]="movable()"
      (moved)="play($event)"
    />
  `,
})
class Page {
  readonly fen = signal(START);
  readonly orientation = signal<Color>('white');
  readonly movable = signal<Color | null>('white');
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

describe('Board', () => {
  let fixture: ComponentFixture<Page>;
  let page: Page;
  let element: HTMLElement;

  beforeEach(async () => {
    // What a browser has and jsdom does not
    HTMLElement.prototype.setPointerCapture = () => {};
    fixture = TestBed.createComponent(Page);
    page = fixture.componentInstance;
    element = fixture.nativeElement;
    await fixture.whenStable();
    element.querySelector('.squares')!.getBoundingClientRect = () =>
      new DOMRect(0, 0, 8 * SQUARE, 8 * SQUARE);
  });

  const button = (square: string) => element.querySelector<HTMLElement>(`[data-square=${square}]`)!;
  const promotions = () => [...element.querySelectorAll<HTMLElement>('app-promotion button')];
  const targets = () =>
    [...element.querySelectorAll<HTMLElement>('.step, .capture')]
      .map((e) => e.dataset['square'])
      .sort();
  const announcement = () => element.querySelector('[aria-live]')!.textContent;
  /** Columns and rows of the white pieces, as the board draws them */
  const whitePlaces = () =>
    [...element.querySelectorAll<HTMLElement>('.piece:not(.black)')].map(({ style }) =>
      ['--x', '--y'].map((name) => Number(style.getPropertyValue(name))),
    );

  async function click(...squares: string[]) {
    for (const square of squares) {
      button(square).click();
      await fixture.whenStable();
    }
  }
  async function press(...keys: string[]) {
    for (const key of keys) {
      const target = document.activeElement as HTMLElement;
      target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      if (key === 'Enter') target.click();
      await fixture.whenStable();
    }
  }
  /** Presses on a square, moves by whole squares and lets go. */
  async function drag(from: string, columns: number, rows: number, end = 'pointerup') {
    const send = async (type: string, x = 0, y = 0) => {
      const place = { clientX: center.x + x * SQUARE, clientY: center.y + y * SQUARE };
      button(from).dispatchEvent(
        new PointerEvent(type, { ...place, pointerId: 1, isPrimary: true, bubbles: true }),
      );
      await fixture.whenStable();
    };
    const all = [...element.querySelectorAll<HTMLElement>('.square')];
    const index = all.indexOf(button(from));
    const center = { x: ((index % 8) + 0.5) * SQUARE, y: (Math.floor(index / 8) + 0.5) * SQUARE };
    await send('pointerdown');
    await send('pointermove', columns, rows);
    await send(end, columns, rows);
  }

  describe('with clicks', () => {
    it('shows where a piece can go and plays the move', async () => {
      await click('g1');
      expect(targets()).toEqual(['f3', 'h3']);
      await click('f3');
      expect(page.moves).toEqual(['g1f3']);
      expect(targets()).toEqual([]);
    });

    it('changes to another piece, and puts it down with a second click', async () => {
      await click('g1', 'e2');
      expect(targets()).toEqual(['e3', 'e4']);
      await click('e2');
      expect(targets()).toEqual([]);
    });

    it('does not play a move that is not legal', async () => {
      await click('g1', 'g5');
      expect(page.moves).toEqual([]);
      expect(targets()).toEqual([]);
    });

    it('lets nobody move the other side, or any piece if nobody is asked', async () => {
      await click('g8');
      expect(targets()).toEqual([]);
      page.movable.set(null);
      await click('g1');
      expect(targets()).toEqual([]);
    });
  });

  describe('with a pointer', () => {
    it('plays the move where the piece is let go', async () => {
      await drag('e2', 0, -2);
      expect(page.moves).toEqual(['e2e4']);
    });

    it('puts the piece back if the move is not legal, or ends outside of the board', async () => {
      await drag('e2', 0, -4);
      await drag('e2', 9, 0);
      await drag('e2', 0, -2, 'pointercancel');
      expect(page.moves).toEqual([]);
      expect(element.querySelector('.lifted')).toBeNull();
      expect(whitePlaces()).toContainEqual([4, 6]);
    });

    it('keeps a piece selected that was only pressed', async () => {
      await drag('g1', 0, 0);
      expect(targets()).toEqual(['f3', 'h3']);
    });

    it('drops the piece if the position changes during the drag', async () => {
      const square = button('e2');
      const send = (type: string, clientY: number) =>
        square.dispatchEvent(
          new PointerEvent(type, {
            clientX: 450,
            clientY,
            pointerId: 1,
            isPrimary: true,
            bubbles: true,
          }),
        );
      send('pointerdown', 650);
      send('pointermove', 450);
      await fixture.whenStable();
      expect(element.querySelector('.lifted')).not.toBeNull();
      page.fen.set('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1');
      await fixture.whenStable();
      expect(element.querySelector('.lifted')).toBeNull();
      send('pointerup', 450);
      expect(page.moves).toEqual([]);
    });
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

    it('stops at the edge', async () => {
      button('e4').focus();
      await press(...Array(9).fill('ArrowRight'));
      expect(document.activeElement).toBe(button('h4'));
    });

    it('puts the piece back with Escape', async () => {
      button('g1').focus();
      await press('Enter', 'Escape');
      expect(targets()).toEqual([]);
    });

    it('has one square in the tab order', () => {
      expect(element.querySelectorAll('.square[tabindex="0"]')).toHaveLength(1);
    });
  });

  describe('promotion', () => {
    beforeEach(async () => {
      page.fen.set(PROMOTION);
      await fixture.whenStable();
    });

    it('asks for the piece before it plays the move', async () => {
      await click('e7', 'd8');
      expect(page.moves).toEqual([]);
      expect(promotions().map((e) => e.ariaLabel ?? e.getAttribute('aria-label'))).toEqual([
        'queen',
        'knight',
        'rook',
        'bishop',
      ]);
      promotions()[1].click();
      await fixture.whenStable();
      expect(page.moves).toEqual(['e7d8n']);
      expect(promotions()).toEqual([]);
    });

    it('works with the keyboard and gives the focus back', async () => {
      button('e7').focus();
      await press('Enter', 'ArrowUp', 'Enter');
      expect(document.activeElement).toBe(promotions()[0]);
      await press('ArrowDown', 'ArrowDown', 'Enter');
      expect(page.moves).toEqual(['e7e8r']);
      expect(document.activeElement).toBe(button('e8'));
    });

    it('shows the pawn on its new square, and back when it is cancelled', async () => {
      await click('e7', 'e8');
      expect(whitePlaces()).toContainEqual([4, 0]);
      await press('Escape');
      expect(whitePlaces()).toContainEqual([4, 1]);
      expect(promotions()).toEqual([]);
      expect(page.moves).toEqual([]);
    });
  });

  describe('turned for Black', () => {
    beforeEach(async () => {
      page.orientation.set('black');
      page.movable.set('black');
      page.fen.set(new Chess(START.replace(' w ', ' b ')).fen());
      await fixture.whenStable();
    });

    it('has h1 in the first corner', () => {
      expect(element.querySelector('.square')).toBe(button('h1'));
    });

    it('drags and walks in the direction that the viewer sees', async () => {
      await drag('g8', 1, -2);
      expect(page.moves).toEqual(['g8f6']);
      button('e4').focus();
      await press('ArrowUp', 'ArrowRight');
      expect(document.activeElement).toBe(button('d3'));
    });
  });

  describe('for a screen reader', () => {
    beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
    afterEach(() => vi.useRealTimers());

    const show = async (fen: string) => {
      page.fen.set(fen);
      TestBed.tick();
      await vi.advanceTimersByTimeAsync(500);
      TestBed.tick();
    };

    it('names the squares', () => {
      expect(button('e2').getAttribute('aria-label')).toBe('e2, white pawn');
      expect(button('e4').getAttribute('aria-label')).toBe('e4');
    });

    it('describes the position in words', async () => {
      await show('6k1/8/8/8/8/8/7P/R4RK1 b - - 0 1');
      const grid = element.querySelector('[role=grid]')!;
      const description = document.getElementById(grid.getAttribute('aria-describedby')!);
      expect(description?.textContent).toBe(
        'White: king g1, rooks a1 and f1, pawn h2. Black: king g8. Black to move.',
      );
    });

    it('says which move was made, also if it is taken back', async () => {
      const chess = new Chess();
      chess.move('e4');
      await show(chess.fen());
      expect(announcement()).toBe("White's move: The pawn goes to e4.");
      await show(START);
      expect(announcement()).toBe('Move taken back. White to move.');
      await show(PROMOTION);
      expect(announcement()).toBe('New position. White to move.');
    });
  });
});
