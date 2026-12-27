import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { LessonStore } from '../lesson/store';
import { MARK_NAME, NAME, sayMove } from '../lesson/words';

/** Next to the board of the start page: the first question to try at once, and the field for the visitor's own game. */
@Component({
  selector: 'app-start',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './start.html',
  styleUrl: './start.css',
})
export class Start {
  protected readonly store = inject(LessonStore);

  /** The words around the position that waits on the board */
  protected readonly first = computed(() => {
    const moment = this.store.openingFacts();
    const { move, mark } = moment.facts;
    return { hint: moment.explanation.hint, pupil: NAME[move.color], played: sayMove(move), mark: MARK_NAME[mark] };
  });
}
