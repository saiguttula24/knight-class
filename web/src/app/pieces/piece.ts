import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type { Color } from '../../../../api/src/contract';
import { SHAPES, type PieceLetter } from './shapes';

export type { PieceLetter } from './shapes';

/** A chess piece. In a text it is as high as the letters and drawn with fewer lines. */
@Component({
  selector: 'app-piece',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    'aria-hidden': 'true',
    '[class.black]': "color() === 'black'",
    '[class.large]': 'large()',
  },
  template: `
    <svg [attr.viewBox]="large() ? '0 0 100 100' : '16 0 68 100'">
      <path class="outline" [attr.d]="shape().outline" />
      @if (large()) {
        <path class="details" [attr.d]="shape().details" />
      }
      @if (shape().eye; as eye) {
        <path class="eye" [attr.d]="eye" />
      }
    </svg>
  `,
  styleUrl: './piece.css',
})
export class Piece {
  readonly piece = input.required<PieceLetter>();
  readonly color = input<Color>('white');
  /** For a whole square of a board: with all lines, and as wide as it is high */
  readonly large = input(false, { transform: booleanAttribute });

  protected readonly shape = computed(() => SHAPES[this.piece()]);
}
