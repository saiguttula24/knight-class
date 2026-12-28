import { computed, Injectable, signal } from '@angular/core';
import type { Line, LineMove } from '../../../../api/src/contract';

/** A move of a text that the board shows instead of the position of the page */
@Injectable({ providedIn: 'root' })
export class Shown {
  /** The visitor points at it. */
  readonly peek = signal<LineMove | undefined>(undefined);
  /** The visitor has pressed it, and the arrow keys go on from there. */
  readonly pressed = signal<{ line: Line; index: number } | undefined>(undefined);

  readonly move = computed<LineMove | undefined>(() => {
    const pressed = this.pressed();
    return this.peek() ?? pressed?.line.moves[pressed.index];
  });

  press(line: Line, index: number): void {
    if (index in line.moves) this.pressed.set({ line, index });
  }

  isPressed(line: Line, index: number): boolean {
    const pressed = this.pressed();
    return pressed?.line === line && pressed.index === index;
  }

  clear(): void {
    this.peek.set(undefined);
    this.pressed.set(undefined);
  }
}
