import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { sayNames } from '../join/words';
import { Kings } from '../kings/kings';
import { Playing } from '../match/playing';
import { Visit } from '../visit/visit';

/** How it works, what it cannot do, where the games come from, and what this browser knows. */
@Component({
  selector: 'app-about',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './about.html',
  styleUrl: './about.css',
})
export class About {
  private readonly kings = inject(Kings);
  private readonly visit = inject(Visit);
  private readonly playing = inject(Playing);
  protected readonly names = computed(() => sayNames(this.kings.players()));
  protected readonly isSure = signal(false);

  protected forget(): void {
    this.kings.forget();
    this.playing.begin('easy', 'white');
    this.visit.goHome();
  }
}
