import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
} from '@angular/core';
import type { Line } from '../../../../api/src/contract';
import { MoveButton } from './move-button';
import { numberOf } from './moves-in-text';
import { Shown } from './shown';

/** A line of the engine to step through, move by move, with the code's sentence about the move on the board. */
@Component({
  selector: 'app-line',
  imports: [MoveButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="row">
      <ol
        class="moves serif"
        [attr.aria-label]="label()"
        (keydown.arrowLeft)="step(-1, $event)"
        (keydown.arrowRight)="step(1, $event)"
      >
        @for (move of line().moves; track $index) {
          <li>
            @if (move.color === 'white' || $first) {
              <span class="number">{{ numberOf(move) }}</span>
            }
            <app-move [move]="move" [line]="line()" [index]="$index" />
          </li>
        }
      </ol>
      <button
        type="button"
        class="step"
        aria-label="Show the next move of this line"
        [disabled]="at() === line().moves.length - 1"
        (click)="step(1)"
      >
        <svg viewBox="0 0 10 10" aria-hidden="true"><path d="m3 1 5 4-5 4z" /></svg>
      </button>
    </div>
    <p class="says" aria-live="polite">{{ says() }}</p>
  `,
  styleUrl: './line.css',
})
export class LineSteps {
  readonly line = input.required<Line>();
  readonly label = input('Moves of the line');

  private readonly shown = inject(Shown);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly numberOf = numberOf;

  /** The move of this line on the board, or -1 */
  protected readonly at = computed(() => {
    const pressed = this.shown.pressed();
    return pressed?.line === this.line() ? pressed.index : -1;
  });
  /** The move on the board in words. As long as none is shown: what comes out of the line. */
  protected readonly says = computed(() => {
    const [line, at] = [this.line(), this.at()];
    return at >= 0 ? line.moves[at].text : (line.material ?? line.ideas[0]?.text ?? '');
  });

  protected step(by: 1 | -1, event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    const next = this.at() + by;
    if (next < 0) return this.shown.clear();
    this.shown.press(this.line(), next);
    if (event) this.host.nativeElement.querySelectorAll<HTMLElement>('.move')[next]?.focus();
  }
}
