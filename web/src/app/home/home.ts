import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { saySearch } from '../join/words';
import { Kings } from '../kings/kings';
import { Shelf } from '../shelf/shelf';
import { Words } from '../text/words';
import { Guests } from '../visit/guests';
import { Visit } from '../visit/visit';
import { sayHelp } from '../visit/words';

/** Below the board: the one thing to do now, all kings of the visitor, and small ways to other things. */
@Component({
  selector: 'app-home',
  imports: [Shelf, Words],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home {
  protected readonly visit = inject(Visit);
  protected readonly kings = inject(Kings);
  private readonly guests = inject(Guests);
  protected readonly today = this.guests.today;

  protected readonly onTheBoard = computed(() => (this.visit.task() ?? this.visit.king())?.game.id);
  /** Every king stands, and none is on its way. */
  protected readonly isIdle = computed(() => {
    const isWaiting = this.guests.isLoading() || this.kings.search().state === 'loading';
    return !this.onTheBoard() && !isWaiting;
  });
  /** A king that was won back can be won once more, just for fun. */
  protected readonly hasStoodUp = computed(() =>
    ['up', 'firm'].includes(this.visit.king()?.standing ?? ''),
  );
  protected readonly isRecall = computed(() => this.visit.task()?.kind === 'recall');
  protected readonly help = computed(() => {
    const state = this.visit.attempt()?.state();
    return state?.phase === 'your-move' ? sayHelp(state) : undefined;
  });
  protected readonly search = computed(() => saySearch(this.kings.search()));
  protected readonly habit = computed(() => this.kings.habits()[0]);
}
