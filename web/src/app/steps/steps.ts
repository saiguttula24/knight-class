import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { Color } from '../../../../api/src/contract';
import { King } from '../king/king';

/** The way back to the fallen king: every good move fills a square, and after the last one he stands up. */
@Component({
  selector: 'app-steps',
  imports: [King],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'img', '[attr.aria-label]': 'label()' },
  template: `
    @for (share of squares(); track $index) {
      <span class="square" [style.--share]="share"></span>
    }
    <app-king [state]="good() < goal() ? 'down' : 'up'" [color]="color()" />
  `,
  styleUrl: './steps.css',
})
export class Steps {
  readonly good = input.required<number>();
  readonly goal = input.required<number>();
  readonly color = input.required<Color>();
  /** How much of the next step is done already, 0 to 1. The last one can take several moves. */
  readonly share = input(0);

  protected readonly squares = computed(() =>
    Array.from({ length: this.goal() }, (_, index) =>
      index < this.good() ? 1 : index === this.good() ? this.share() : 0,
    ),
  );
  protected readonly label = computed(() => `${this.good()} of ${this.goal()} good moves`);
}
