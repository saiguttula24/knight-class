import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Sound } from '../sound/sound';

/** Turns the sounds of wood off and on again. */
@Component({
  selector: 'app-speaker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" [attr.aria-label]="label()" [title]="label()" (click)="toggle()">
      <svg viewBox="0 0 26 26" aria-hidden="true">
        <path d="M4 10v6h4l5 4V6l-5 4z" />
        <path
          [attr.d]="
            sound.isOn()
              ? 'M17 9.5c1.8 2 1.8 5 0 7M20 7c3.2 3.4 3.2 8.6 0 12'
              : 'M17.5 10l6 6m0-6l-6 6'
          "
        />
      </svg>
    </button>
  `,
  styles: `
    button {
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      padding: 0;
      border: 0;
      background: none;
    }
    button:hover {
      color: var(--lit);
    }
    svg {
      width: 25px;
      height: 25px;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
  `,
})
export class Speaker {
  protected readonly sound = inject(Sound);
  protected readonly label = computed(() =>
    this.sound.isOn() ? 'Turn the sound off' : 'Turn the sound on',
  );

  protected toggle(): void {
    this.sound.toggle();
    this.sound.play('move');
  }
}
