import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { Color } from '../../../../api/src/contract';
import { King, type KingState } from '../king/king';

/** Four big squares of the board: two words, and below them the two kings of a game. White has the dark square, Black the light one. */
@Component({
  selector: 'app-duel',
  imports: [King],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.silent]': '!isSaid()' },
  template: `
    <span class="square light first">{{ words()[0] }}</span>
    <span class="square dark second">{{ words()[1] }}</span>
    @for (king of kings(); track king.color) {
      <div class="square" [class]="king.color === 'white' ? 'dark' : 'light'">
        <app-king
          [color]="king.color"
          [seed]="king.color === 'white' ? 0 : 1"
          [state]="king.state"
          [arriving]="king.isFalling"
        />
      </div>
    }
  `,
  styleUrl: './duel.css',
})
export class Duel {
  readonly words = input.required<readonly [string, string]>();
  /** False until the king has landed */
  readonly isSaid = input(true);
  /** The side of the visitor */
  readonly side = input.required<Color>();
  readonly mine = input.required<KingState>();
  readonly theirs = input.required<KingState>();

  protected readonly kings = computed(() =>
    (['white', 'black'] as const).map((color) => {
      const isMine = color === this.side();
      const state = isMine ? this.mine() : this.theirs();
      return { color, state, isFalling: !isMine && state === 'down' };
    }),
  );
}
