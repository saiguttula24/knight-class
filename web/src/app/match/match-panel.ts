import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Address } from '../address';
import { Ceremony } from '../finale/ceremony';
import { King } from '../king/king';
import { LEVELS } from './levels';
import { Playing } from './playing';
import { sayMatch } from './words';

/** Below the board during a game on this page */
@Component({
  selector: 'app-match',
  imports: [King],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './match-panel.html',
  styleUrl: './match-panel.css',
})
export class MatchPanel {
  protected readonly playing = inject(Playing);
  private readonly address = inject(Address);
  private readonly ceremony = inject(Ceremony);

  protected readonly LEVELS = LEVELS;
  protected readonly isOver = computed(() => this.playing.state().phase === 'over');
  /** The two big kings say it already, and what comes next waits until they have. */
  protected readonly hasWon = computed(() => this.playing.state().result === 'won');
  protected readonly isSaid = computed(() => !this.hasWon() || this.ceremony.act() === 'words');
  protected readonly says = computed(() =>
    sayMatch(this.playing.state(), this.playing.side(), this.playing.fallen()),
  );
  /** Whoever has won is ready for the next one. */
  protected readonly stronger = computed(() => {
    const now = LEVELS.findIndex(({ level }) => level === this.playing.level());
    return this.hasWon() ? LEVELS[now + 1] : undefined;
  });

  protected save = (id: string): void => this.address.go({ page: 'king', id });
}
