import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import type { Line, LineMove } from '../../../../api/src/contract';
import { LessonStore } from '../lesson/store';
import { Piece } from '../pieces/piece';
import { splitSan } from './moves-in-text';

/**
 * A move inside a text, in figurine notation. Pointing at it or reaching it with the keyboard shows it
 * on the board. Pressing it keeps it there, so the arrow keys can walk along its line.
 */
@Component({
  selector: 'app-move',
  imports: [Piece],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      class="move"
      [attr.aria-label]="move().san + '. ' + move().text"
      [attr.aria-pressed]="isShown()"
      (pointermove)="onPoint($event)"
      (pointerleave)="store.peek.set(undefined)"
      (focus)="onFocus($event)"
      (blur)="store.peek.set(undefined)"
      (click)="toggle()"
    >
      @if (figure().piece; as piece) {
        <app-piece [piece]="piece" [color]="move().color" />
      }
      <span>{{ figure().rest }}</span>
    </button>
  `,
})
export class MoveButton {
  readonly move = input.required<LineMove>();
  readonly line = input.required<Line>();
  /** Where the move stands in its line */
  readonly index = input.required<number>();

  protected readonly store = inject(LessonStore);
  protected readonly figure = computed(() => splitSan(this.move().san));
  protected readonly isShown = computed(() => this.store.isShown(this.line(), this.index()));

  /**
   * Only a mouse that really moves shows the move. When the page changes under a mouse that rests,
   * the browser also says that the pointer has arrived, and the board would change for no visible reason.
   */
  protected onPoint(event: PointerEvent): void {
    const hasMoved = event.movementX !== 0 || event.movementY !== 0;
    if (event.pointerType === 'mouse' && hasMoved && this.store.peek() !== this.move()) this.store.peek.set(this.move());
  }

  /** A finger that presses the button also focuses it. Only the keyboard should show the move by focus alone. */
  protected onFocus(event: FocusEvent): void {
    if ((event.target as HTMLElement).matches(':focus-visible')) this.store.peek.set(this.move());
  }

  protected toggle(): void {
    this.store.peek.set(undefined);
    if (this.isShown()) this.store.showLesson();
    else this.store.showLine(this.line(), this.index());
  }
}
