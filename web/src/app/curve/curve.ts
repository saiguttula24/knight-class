import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { Game, MomentFacts } from '../../../../api/src/contract';
import { MARK_NAME, sayMove, sayStanding } from '../lesson/words';
import { drawShare, indexAt, placeSigns } from './shape';

const KEYS: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowDown: -1,
  ArrowUp: 1,
  PageDown: -10,
  PageUp: 10,
  Home: -1000,
  End: 1000,
};

/**
 * Who was winning, position by position: the light part is White's share, the dark part Black's.
 * It is also the slider that goes through the game.
 */
@Component({
  selector: 'app-curve',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './curve.html',
  styleUrl: './curve.css',
  host: { '(window:resize)': 'measure()' },
})
export class Curve {
  readonly game = input.required<Game>();
  /** White's share at every position, 0 to 100. Undefined where the engine has not been yet. */
  readonly shares = input.required<(number | undefined)[]>();
  readonly moments = input<MomentFacts[]>([]);
  readonly index = input(0);
  readonly current = input(-1);
  /** False while the engine works: the curve only grows then */
  readonly usable = input(true);
  readonly indexChange = output<number>();
  readonly momentChosen = output<number>();

  private readonly strip = viewChild.required<ElementRef<HTMLElement>>('strip');
  private readonly width = signal(0);

  protected readonly positions = computed(() => this.game().moves.length + 1);
  protected readonly shape = computed(() => drawShare(this.padded()));
  protected readonly isComplete = computed(() => this.shape().reached === this.positions());
  protected readonly thumb = computed(() => (this.index() / this.positions()) * 100);
  protected readonly words = computed(() =>
    sayStanding(this.game(), this.index(), this.shares()[this.index()]),
  );

  protected readonly signs = computed(() => {
    const [width, moments] = [this.width(), this.moments()];
    const size = Math.max(40, Math.min(56, width / 14));
    const wanted = moments.map(({ ply }) => (ply / this.positions()) * width);
    const placed = placeSigns(wanted, size, width);
    return moments.map((facts, index) => ({
      mark: facts.mark,
      left: placed[index],
      size,
      label: `Moment ${index + 1}: ${sayMove(facts.move)}, ${MARK_NAME[facts.mark]}`,
    }));
  });
  protected readonly ticks = computed(() => this.moments().map(({ ply }) => ply));

  private readonly padded = computed(() =>
    Array.from({ length: this.positions() }, (_, index) => this.shares()[index]),
  );

  constructor() {
    queueMicrotask(() => this.measure());
  }

  protected measure(): void {
    this.width.set(this.strip().nativeElement.clientWidth);
  }

  protected onKey(event: KeyboardEvent): void {
    const by = KEYS[event.key];
    if (!by || !this.usable()) return;
    event.preventDefault();
    event.stopPropagation();
    this.indexChange.emit(Math.max(0, Math.min(this.positions() - 1, this.index() + by)));
  }

  protected onPointer(event: PointerEvent): void {
    if (!this.usable() || (event.type === 'pointermove' && event.buttons === 0)) return;
    const strip = this.strip().nativeElement;
    if (event.type === 'pointerdown') strip.setPointerCapture(event.pointerId);
    const box = strip.getBoundingClientRect();
    this.indexChange.emit(indexAt(event.clientX - box.left, box.width, this.positions()));
  }
}
