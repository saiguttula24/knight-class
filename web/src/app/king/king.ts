import {
  afterNextRender,
  afterRenderEffect,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  untracked,
  viewChild,
} from '@angular/core';
import type { Color } from '../../../../api/src/contract';
import { SHAPES } from '../pieces/shapes';
import {
  FALL,
  FIRST_WOBBLE,
  isCalm,
  LANDING,
  RISE,
  STIR,
  stomp,
  TILTED,
  WOBBLE,
} from './movements';
import { framesOf, placeOf, pose } from './pose';
import { LYING, type Swing } from './rocking';

export type KingState = 'down' | 'up' | 'wobbling' | 'firm';

/** A movement on the screen */
interface Act {
  tilts: number[];
  side: number;
  delay: number;
  animation: Animation;
}

const TILTS: Record<KingState, number> = { down: LYING, up: 0, wobbling: TILTED, firm: 0 };

/** Without a screen, as in tests, nothing moves. */
const canMove = () => 'animate' in Element.prototype && !isCalm();

/**
 * The king of a game: it lies on the ground, stands up, wobbles and stands for good. It is as large as the
 * letters around it and always takes the same room. The ground is the lower edge of its box.
 */
@Component({
  selector: 'app-king',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    'aria-hidden': 'true',
    '[class.black]': "color() === 'black'",
    '[class.firm]': "state() === 'firm'",
    '[style.--landed.ms]': 'landing + delay()',
  },
  template: `
    <svg class="plinth" viewBox="0 0 100 100">
      <rect class="outline" x="9" y="91" width="82" height="9" />
    </svg>
    <svg #body class="body" viewBox="0 -11 100 100" [style.transform]="resting()">
      <path class="outline" [attr.d]="shape.outline" />
      <path class="details" [attr.d]="shape.details" />
    </svg>
  `,
  styleUrl: './king.css',
})
export class King {
  readonly state = input.required<KingState>();
  readonly color = input<Color>('white');
  /** A small number, so that the kings on a shelf lie a little differently. 0 lies to the right, 1 to the left. */
  readonly seed = input(0);
  /** The king falls over now, in front of the visitor. */
  readonly arriving = input(false, { transform: booleanAttribute });
  /** Milliseconds until the king begins to move, if it waits for another one */
  readonly delay = input(0);
  /** The movement after a change of state is over. */
  readonly settled = output<void>();

  protected readonly shape = SHAPES.k;
  protected readonly landing = LANDING;
  private readonly place = computed(() => placeOf(this.seed()));
  protected readonly resting = computed(() => pose(TILTS[this.state()], this.place()));

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly body = viewChild.required<ElementRef<SVGSVGElement>>('body');
  private act?: Act;

  constructor() {
    let last: KingState | undefined;
    afterRenderEffect(() => {
      const [before, state] = [last, this.state()];
      last = state;
      const isFalling = state === 'down' && this.arriving();
      untracked(() => {
        if (isFalling) void this.moveOn(FALL);
        else if (before && before !== state) this.change(before);
        else if (!before && state === 'wobbling') this.show(WOBBLE, this.place().late);
      });
    });

    const end = new AbortController();
    afterNextRender(() => {
      const control = this.host.closest('a, button') ?? this.host;
      for (const event of ['pointerenter', 'focus']) {
        control.addEventListener(event, () => this.answer(), { signal: end.signal });
      }
    });
    inject(DestroyRef).onDestroy(() => {
      end.abort();
      this.act?.animation.cancel();
      this.act = undefined;
    });
  }

  private change(before: KingState): void {
    const state = this.state();
    if (state === 'wobbling') return void this.moveOn(FIRST_WOBBLE);
    if (state === 'down' || before === 'firm') return;
    if (before === 'down') return void this.moveOn(RISE);
    const lean = this.leanNow(before);
    void this.moveOn(stomp(Math.abs(lean)), Math.sign(lean) || this.place().side);
  }

  /** How far the king leans to the right at this moment, also in the middle of a movement */
  private leanNow(before: KingState): number {
    if (!this.act) return TILTS[before] * this.place().side;
    const { tilts, side, delay, animation } = this.act;
    const at = Math.round(Number(animation.currentTime) - delay);
    return tilts[Math.min(Math.max(at, 0), tilts.length - 1)] * side;
  }

  /** Somebody points at the king or at the button around it. */
  private answer(): void {
    if (this.act?.animation.playState === 'running') return;
    if (this.state() === 'wobbling') this.show(WOBBLE);
    if (this.state() === 'down') this.show(STIR);
  }

  /** Gets into the new state and says when nothing moves any more. */
  private async moveOn(swing: Swing, side?: number): Promise<void> {
    this.show(swing, this.delay(), side);
    const act = this.act;
    const animations = canMove() ? this.host.getAnimations({ subtree: true }) : [];
    await Promise.allSettled(animations.map(({ finished }) => finished));
    const isInterrupted = act !== this.act;
    if (!isInterrupted) this.settled.emit();
  }

  private show(swing: Swing, delay = 0, side = this.place().side): void {
    if (!canMove()) return;
    this.act?.animation.cancel();
    const frames = framesOf(swing, { ...this.place(), side });
    const duration = swing.tilts.length - 1;
    const animation = this.body().nativeElement.animate(frames, {
      duration,
      delay,
      fill: 'backwards',
    });
    this.act = { tilts: swing.tilts, side, delay, animation };
  }
}
