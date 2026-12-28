import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { King } from '../king/king';
import { Visit } from '../visit/visit';

/** Below the very first board: how that game was lost, and that one move is enough. */
@Component({
  selector: 'app-first',
  imports: [King],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="story">
      <app-king state="down" [color]="side()" [seed]="0" />
      <p class="serif" aria-live="polite">{{ says() }}</p>
    </div>
    <div>
      <p class="coach">An AI coach explains what went wrong, and our code checks every sentence.</p>
      <p class="ways">
        <a class="quiet" href="#add">Bring my own games</a>
        <a class="quiet" href="#about">How it works</a>
      </p>
    </div>
  `,
  styleUrl: './first.css',
})
export class First {
  private readonly attempt = inject(Visit).attempt;
  protected readonly side = computed(() => this.attempt()?.task.game.side ?? 'white');
  protected readonly says = computed(() => {
    const attempt = this.attempt();
    const { stop, help } = attempt?.state() ?? {};
    return stop?.text ?? help?.text ?? `${attempt?.task.ours?.about} One move wins it back.`;
  });
}
