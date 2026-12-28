import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Sound } from './sound';

/** Turns the sounds of the page off and on again. */
@Component({
  selector: 'app-sound-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" [title]="label()" (click)="toggle()">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path class="body" d="M2.5 9h3.8L12 4.2v15.6L6.3 15H2.5z" />
        @if (sound.isOn()) {
          <path d="M15.8 8.7a4.7 4.7 0 0 1 0 6.6M18.9 5.6a9 9 0 0 1 0 12.8" />
        } @else {
          <path d="m15.8 9 6 6m0-6-6 6" />
        }
      </svg>
      <span class="spoken">{{ label() }}</span>
    </button>
  `,
  styles: `
    button {
      display: grid;
      place-items: center;
      width: var(--press, 2.75rem);
      height: var(--press, 2.75rem);
      padding: 0;
      border: 0;
      background: none;
    }
    button:hover {
      background: var(--light);
      color: var(--ink);
    }
    svg {
      width: 1.625rem;
      height: 1.625rem;
      fill: none;
      stroke: currentColor;
      stroke-width: 2.2;
    }
    .body {
      fill: currentColor;
      stroke-linejoin: round;
    }
  `,
})
export class SoundButton {
  protected readonly sound = inject(Sound);
  protected readonly label = computed(() =>
    this.sound.isOn() ? 'Turn the sound off' : 'Turn the sound on',
  );

  protected toggle(): void {
    this.sound.toggle();
    this.sound.play('move');
  }
}
