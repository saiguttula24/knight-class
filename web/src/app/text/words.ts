import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { Line } from '../../../../api/src/contract';
import { MoveButton } from './move-button';
import { drawParts, findMoves } from './moves-in-text';

/** A text of the coach or of the code. Every move in it that the engine has looked at becomes a button. */
@Component({
  selector: 'app-words',
  imports: [MoveButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (part of parts(); track $index) {
      @if ('text' in part) {
        <span>{{ part.text }}</span>
      } @else {
        <span class="keep"
          ><app-move
            [move]="part.found.move"
            [line]="part.found.line"
            [index]="part.found.index"
          />{{ part.tail }}</span
        >
      }
    }
  `,
})
export class Words {
  readonly text = input.required<string>();
  /** The lines whose moves the text may name, the most likely one first */
  readonly lines = input.required<Line[]>();

  protected readonly parts = computed(() => drawParts(findMoves(this.text(), this.lines())));
}
