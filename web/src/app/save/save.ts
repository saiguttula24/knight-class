import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Kings } from '../kings/kings';
import { Steps } from '../steps/steps';
import { Words } from '../text/words';
import { Visit } from '../visit/visit';
import { sayHelp, sayNext } from '../visit/words';

/** Below the board during a rescue: what the page says about the last move, the steps, and one button for help. */
@Component({
  selector: 'app-save',
  imports: [Steps, Words],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './save.html',
  styleUrl: './save.css',
})
export class Save {
  protected readonly visit = inject(Visit);
  private readonly kings = inject(Kings);
  /** The engine is not awake yet, or it has not looked at this game. */
  protected readonly waiting = computed(() => {
    if (this.visit.king()) return 'Looking for the moment that lost this game.';
    return this.visit.early() ? 'Looking at your move.' : 'It is your move.';
  });
  protected readonly next = computed(() => sayNext(this.visit.following()));
  protected readonly hasKings = computed(() => this.kings.shelf().length > 0);
  /** What the button offers. Nothing while the engine thinks, and nothing after everything has been said. */
  protected readonly help = computed(() => {
    const state = this.visit.attempt()?.state();
    return state && (state.phase === 'your-move' || state.phase === 'stopped')
      ? sayHelp(state)
      : undefined;
  });

  /** For example if the engine does not answer any more */
  protected readonly isStuck = computed(
    () => !!this.visit.attempt()?.state().problem && !this.help(),
  );

  /** After the last help the button is gone. Whoever uses the keyboard goes on with the piece that has to move. */
  protected giveHelp(event: MouseEvent): void {
    this.visit.attempt()?.help();
    const isFromKeyboard = event.detail === 0;
    if (isFromKeyboard && !this.help())
      setTimeout(() =>
        document.querySelector<HTMLElement>('app-board .square[tabindex="0"]')?.focus(),
      );
  }
}
