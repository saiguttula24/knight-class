import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { King } from '../king/king';
import { CRASH } from '../king/movements';
import type { ShelfKing } from '../kings/king';
import { Sound } from '../sound/sound';
import { sayKing } from '../visit/words';

/** Milliseconds between two kings that fall onto the shelf, and for all of them together */
const ONE_BY_ONE = 240;
const ALL = 2200;
/** More than this are only shown to those who want to see them. */
const MOST = 24;
/** Kings that have fallen in front of the visitor. They do it only once. */
const fallen = new Set<string>();

/** The lost games of the visitor as kings, the newest first. The one that is on the board stands out. */
@Component({
  selector: 'app-shelf',
  imports: [King],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul aria-label="Your kings" [class]="size()">
      @for (king of drawn(); track king.id) {
        <li>
          <button
            type="button"
            [class.chosen]="king.id === chosen()"
            [attr.aria-current]="king.id === chosen() || null"
            [attr.aria-label]="king.label"
            [title]="king.label"
            (click)="choose.emit(king.id)"
          >
            <app-king
              [state]="king.standing"
              [color]="king.color"
              [seed]="king.seed"
              [arriving]="king.isFalling"
              [delay]="king.delay"
            />
          </button>
        </li>
      }
    </ul>
    @if (areMore()) {
      <button type="button" class="quiet" (click)="isOpen.set(true)">Show all kings</button>
    }
  `,
  styleUrl: './shelf.css',
})
export class Shelf {
  readonly kings = input.required<ShelfKing[]>();
  readonly chosen = input<string>();
  readonly choose = output<string>();

  protected readonly size = computed(() => {
    const count = this.kings().length;
    return count <= 4 ? 'few' : count <= 14 ? 'some' : 'many';
  });
  protected readonly isOpen = signal(false);
  protected readonly areMore = computed(() => !this.isOpen() && this.kings().length > MOST);
  protected readonly drawn = computed(() => {
    const kings = this.areMore() ? this.kings().slice(0, MOST) : this.kings();
    const isArriving = ({ isNew, standing, game }: ShelfKing) =>
      isNew && standing === 'down' && !fallen.has(game.id);
    const pause = Math.min(ONE_BY_ONE, ALL / kings.filter(isArriving).length);
    let falling = 0;
    return kings.map((king) => {
      const { id, side } = king.game;
      const isFalling = isArriving(king);
      return {
        id,
        standing: king.standing,
        color: side,
        isFalling,
        delay: isFalling ? pause * falling++ : 0,
        seed: seedOf(id),
        label: sayKing(king, Date.now()),
      };
    });
  });

  private readonly knocks: ReturnType<typeof setTimeout>[] = [];

  constructor() {
    const sound = inject(Sound);
    effect(() => {
      for (const { id, delay } of this.drawn().filter(({ isFalling }) => isFalling)) {
        fallen.add(id);
        // Every king knocks on the wood once, so a whole row sounds like dominoes.
        this.knocks.push(setTimeout(() => sound.play('move'), delay + CRASH));
      }
    });
    inject(DestroyRef).onDestroy(() => this.knocks.forEach(clearTimeout));
  }
}

/** A king lies the same way on every visit, also when others arrive next to it. */
const seedOf = (id: string): number =>
  [...id].reduce((sum, sign) => (sum * 31 + sign.charCodeAt(0)) % 997, 7) + 2;
