import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
} from '@angular/core';
import { isCalm } from '../../king/movements';
import type { LetterState } from '../contract';

/** What can be seen moving. Every other change of state is a change of the picture. */
type Movement = 'sealing' | 'opening' | 'changing';

const ORDER: LetterState[] = ['hidden', 'sealed', 'open'];
/** If the state changes again in the middle of a movement, the rest of it goes by quickly. */
const HURRY = 4;

/** Without a screen, as in tests, nothing moves. */
const canMove = () => 'getAnimations' in Element.prototype && !isCalm();

/**
 * A note that is folded, goes into an envelope and gets a seal of wax. Later the seal breaks, and the note can be read.
 * The words come into the page when the note opens, never before.
 */
@Component({
  selector: 'app-letter',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-pose]': 'pose()', '[attr.data-movement]': 'movement()' },
  templateUrl: './letter.html',
  styleUrls: ['./letter.css', './movements.css'],
})
export class Letter {
  readonly state = input.required<LetterState>();
  /** '7F3A 91C2', on the envelope once it is sealed */
  readonly number = input('');
  /** The text of the note, only used in the state 'open' */
  readonly words = input('');
  /** '28 December 2026, 17:04' */
  readonly signedAt = input('');
  /** The movement after a change of state is over. */
  readonly settled = output<LetterState>();

  /** What lies there. It begins with the first state, and after that only `follow` changes it. */
  protected readonly pose = linkedSignal<LetterState, LetterState>({
    source: this.state,
    computation: (state, before) => before?.value ?? state,
  });
  protected readonly movement = signal<Movement | undefined>(undefined);
  protected readonly isStill = computed(() => !this.movement());
  /** The first sentence is what the opponent expects, so it is written larger than the rest. */
  protected readonly parts = computed(() => {
    const [first] = this.words().match(/^.*?[.?](?= |$)/) ?? [this.words()];
    return { first, rest: this.words().slice(first.length).trim() };
  });
  protected readonly name = computed(() => {
    if (this.pose() === 'open') return 'The note, unfolded, in front of its envelope';
    if (this.pose() === 'hidden') return 'A folded note next to an open envelope';
    return this.number() ? `A sealed envelope, number ${this.number()}` : 'A sealed envelope';
  });

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly life = inject(DestroyRef);

  constructor() {
    effect(() => {
      this.state();
      untracked(() => void this.follow());
    });
  }

  /** Goes from state to state until nothing is left to do. A change on the way only makes it faster. */
  private async follow(): Promise<void> {
    if (this.movement()) return this.hurry();
    if (this.pose() === this.state()) return;
    while (canMove() && this.pose() !== this.state()) {
      await this.move();
      if (this.life.destroyed) return;
    }
    this.pose.set(this.state());
    this.settled.emit(this.pose());
  }

  private async move(): Promise<void> {
    const [from, to] = [this.pose(), this.state()].map((state) => ORDER.indexOf(state));
    const next = to > from ? from + 1 : to;
    this.movement.set(to < from ? 'changing' : ORDER[next] === 'sealed' ? 'sealing' : 'opening');
    this.pose.set(ORDER[next]);
    await new Promise<void>((resolve) =>
      afterNextRender(() => resolve(), { injector: this.injector }),
    );
    await Promise.allSettled(this.animations().map(({ finished }) => finished));
    this.movement.set(undefined);
  }

  private hurry(): void {
    for (const animation of this.animations()) animation.updatePlaybackRate(HURRY);
  }

  private animations(): Animation[] {
    return this.host.getAnimations({ subtree: true });
  }
}
