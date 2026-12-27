import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, untracked, viewChild } from '@angular/core';
import { Board } from './board/board';
import { About } from './about';
import { Curve } from './curve/curve';
import { MomentPanel } from './lesson/moment';
import { Recap } from './lesson/recap';
import { LessonStore } from './lesson/store';
import { NAME } from './lesson/words';
import { Piece } from './pieces/piece';
import { Start } from './start/start';

const TITLE = document.title;

/** Keys that belong to the thing that has the focus, not to the game on the board */
const HAS_OWN_ARROWS = 'input, textarea, select, [role="slider"], app-board, app-line';

@Component({
  selector: 'app-root',
  imports: [About, Board, Curve, MomentPanel, Piece, Recap, Start],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
  styleUrl: './app.css',
  host: {
    '(window:hashchange)': 'followAddress()',
    '(document:keydown.arrowLeft)': 'walk($event, -1)',
    '(document:keydown.arrowRight)': 'walk($event, 1)',
    '(document:keydown.escape)': 'store.showLesson()',
  },
})
export class App {
  protected readonly store = inject(LessonStore);
  private readonly board = viewChild.required<ElementRef<HTMLElement>>('board');
  private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');

  protected readonly pupil = computed(() => NAME[this.store.side()]);
  protected readonly facts = computed(() => this.store.moments().map((moment) => moment.facts));
  protected readonly where = computed(() => {
    const [current, moments] = [this.store.current(), this.store.moments().length];
    return current < moments ? `Moment ${current + 1} of ${moments}` : 'Looking back';
  });

  constructor() {
    void this.store.load();
    this.followAddress();
    effect(() => {
      const place = `${this.store.page()} ${this.store.current()}`;
      untracked(() => this.arrive(place));
    });
    effect(() => {
      document.title = this.store.page() === 'start' ? TITLE : `${this.store.title()} · Knight Class`;
    });
  }

  protected followAddress(): void {
    void this.store.follow(decodeURIComponent(location.hash.slice(1)));
  }

  protected play(uci: string): void {
    if (this.store.page() === 'start') this.store.startWithTry(uci);
    else void this.store.tryMove(uci);
  }

  /** On a phone the field for the visitor's own game is below the board. */
  protected goToOwnGame(): void {
    this.panel().nativeElement.querySelector<HTMLElement>('#pgn')?.focus();
  }

  protected walk(event: Event, by: 1 | -1): void {
    if (this.store.page() !== 'lesson' || (event.target as HTMLElement).closest(HAS_OWN_ARROWS)) return;
    event.preventDefault();
    this.store.walk(by);
  }

  private lastPlace = 'start 0';

  /** A new page or a new moment starts at its top, with the board in view and the focus on its heading. */
  private arrive(place: string): void {
    if (place === this.lastPlace) return;
    this.lastPlace = place;
    requestAnimationFrame(() => {
      const [board, panel] = [this.board().nativeElement, this.panel().nativeElement];
      const isBeside = board.getBoundingClientRect().right <= panel.getBoundingClientRect().left;
      const top = isBeside || place.startsWith('start') ? 0 : panel.offsetTop - board.offsetHeight;
      window.scrollTo({ top, behavior: 'instant' });
      if (!place.startsWith('start')) panel.querySelector<HTMLElement>('#moment')?.focus({ preventScroll: true });
    });
  }
}
