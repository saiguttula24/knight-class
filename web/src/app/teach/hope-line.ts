import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { type Point, smoothLine } from './line';

const [WIDTH, HEIGHT, EDGE] = [500, 128, 24];

/** How close the chance was, move by move, as the opponent estimated it. The tip glows. */
@Component({
  selector: 'app-hope-line',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg [attr.viewBox]="box" role="img" [attr.aria-label]="label()">
      <path class="ground" [attr.d]="ground" />
      <path class="later" [attr.d]="whole()" />
      <path class="past" [attr.d]="past()" />
      <circle class="glow" [attr.cx]="tip()[0]" [attr.cy]="tip()[1]" r="22" />
      <circle class="tip" [attr.cx]="tip()[0]" [attr.cy]="tip()[1]" r="11" />
    </svg>
  `,
  styles: `
    :host,
    svg {
      display: block;
      width: 100%;
      overflow: visible;
    }
    path {
      fill: none;
      stroke-width: 3;
      stroke-linejoin: round;
      stroke-linecap: round;
    }
    .ground {
      stroke: rgb(246 239 229 / 0.24);
      stroke-width: 1.5;
    }
    .later {
      stroke: #8e877f;
      stroke-width: 4;
      stroke-dasharray: 0.1 11;
    }
    .past {
      stroke: var(--ivory);
    }
    .tip {
      fill: var(--lit);
    }
    .glow {
      fill: var(--lit);
      fill-opacity: 0.22;
    }
    @media (prefers-reduced-motion: no-preference) {
      circle {
        transition:
          cx 0.35s ease-out,
          cy 0.35s ease-out;
      }
    }
  `,
})
export class HopeLine {
  /** 0 to 100, one for every move of the opponent */
  readonly values = input.required<number[]>();
  readonly index = input.required<number>();

  protected readonly box = `0 0 ${WIDTH} ${HEIGHT}`;
  protected readonly ground = `M0 ${HEIGHT - EDGE}H${WIDTH}`;
  private readonly points = computed<Point[]>(() => {
    const values = this.values();
    const step = (WIDTH - 2 * EDGE) / Math.max(1, values.length - 1);
    return values.map((value, at) => [
      EDGE + at * step,
      HEIGHT - EDGE - (value / 100) * (HEIGHT - 2 * EDGE),
    ]);
  });
  private readonly at = computed(() => Math.min(this.index(), this.values().length - 1));
  protected readonly whole = computed(() => smoothLine(this.points()));
  /** The first curves of the whole line, so that it lies exactly on the dots */
  protected readonly past = computed(() =>
    this.whole()
      .split(/(?=C)/)
      .slice(0, this.at() + 1)
      .join(''),
  );
  protected readonly tip = computed(() => this.points()[this.at()] ?? [EDGE, HEIGHT - EDGE]);
  protected readonly label = computed(
    () =>
      `My estimate, move by move: ${this.values()
        .map((value) => `${value}%`)
        .join(', ')}`,
  );
}
