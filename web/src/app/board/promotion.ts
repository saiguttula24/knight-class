import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
} from '@angular/core';
import type { Color } from '../../../../api/src/contract';
import { Piece } from '../pieces/piece';
import { NAMES, type PieceLetter } from '../pieces/shapes';

/** Asks which piece a pawn becomes, in a column that starts on the pawn's new square with the queen. */
@Component({
  selector: 'app-promotion',
  imports: [Piece],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'dialog',
    'aria-label': 'Choose the new piece',
    '(keydown.arrowdown)': 'walk($event, 1)',
    '(keydown.arrowup)': 'walk($event, -1)',
  },
  template: `
    @for (letter of letters(); track letter) {
      <button type="button" [attr.aria-label]="names[letter]" (click)="chosen.emit(letter)">
        <app-piece large [piece]="letter" [color]="color()" />
      </button>
    }
  `,
  styleUrl: './promotion.css',
})
export class Promotion {
  readonly color = input.required<Color>();
  readonly upwards = input(false);
  readonly takesFocus = input(false);
  readonly chosen = output<PieceLetter>();

  protected readonly names = NAMES;
  protected readonly letters = computed<PieceLetter[]>(() =>
    this.upwards() ? ['b', 'r', 'n', 'q'] : ['q', 'n', 'r', 'b'],
  );

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterNextRender(() => {
      const queen = this.letters().indexOf('q');
      if (this.takesFocus()) element.querySelectorAll('button')[queen].focus();
    });
  }

  protected walk(event: Event, step: 1 | -1): void {
    event.preventDefault();
    event.stopPropagation();
    const button = event.target as HTMLElement;
    const next = step === 1 ? button.nextElementSibling : button.previousElementSibling;
    (next as HTMLElement | null)?.focus();
  }
}
