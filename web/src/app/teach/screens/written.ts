import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { isCalm } from '../../king/movements';
import { Sound } from '../../sound/sound';
import type { LetterState, View } from '../contract';
import type { Written } from '../course';
import { Fold } from '../fold';
import { Letter, shortSeal, Table } from '../parts';
import { Teacher } from '../teacher';
import { WholeNumber } from '../whole-number';
import { sayWhen } from '../words';

/** Milliseconds. Long enough to see that there is a note before it goes into its envelope. */
const LOOK = 900;
/** Milliseconds from there until the seal touches the paper, in the movement of the letter */
const LANDS = 1640;

/** The note goes into its envelope and gets a seal, before the game begins. */
@Component({
  selector: 'app-written',
  imports: [Fold, Letter, Table, WholeNumber],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './written.html',
  styleUrl: './written.css',
})
export class WrittenScreen {
  readonly course = input.required<Written>();
  readonly view = input.required<View>();
  protected readonly teacher = inject(Teacher);
  protected readonly sayWhen = sayWhen;
  protected readonly number = computed(() => shortSeal(this.course().sealed.seal));
  protected readonly state = signal<LetterState>('hidden');
  protected readonly isSealed = signal(false);

  constructor() {
    const sound = inject(Sound);
    const timers = [
      setTimeout(() => this.state.set('sealed'), LOOK),
      setTimeout(() => sound.play('capture'), LOOK + (isCalm() ? 0 : LANDS)),
    ];
    inject(DestroyRef).onDestroy(() => timers.forEach(clearTimeout));
  }

  protected settle(): void {
    if (this.state() === 'sealed') this.isSealed.set(true);
  }
}
