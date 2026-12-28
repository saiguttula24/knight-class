import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { NAME } from '../../../../api/src/chess/words';
import { LineSteps } from '../text/line';
import { LessonStore } from './store';
import { sayMove, sayWhoWrote } from './words';

/** After the last moment: the whole game in a few sentences, what to practice, and what the agent did. */
@Component({
  selector: 'app-recap',
  imports: [LineSteps],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './recap.html',
  styleUrl: './recap.css',
})
export class Recap {
  protected readonly store = inject(LessonStore);
  protected readonly lesson = computed(() => this.store.lesson()!);
  protected readonly pupil = computed(() => NAME[this.lesson().side]);

  /** The lines the agent asked the engine about, with the move of the game they belong to */
  protected readonly tried = computed(() =>
    this.lesson().moments.flatMap(({ facts, explanation }) =>
      explanation.tried.map((line) => ({ at: sayMove(facts.move), line })),
    ),
  );
  protected readonly whoWrote = computed(() => {
    const { isSaved, coach } = this.store;
    const words = sayWhoWrote(
      this.lesson().model ? 'coach' : 'engine',
      isSaved(),
      coach.state(),
      coach.note(),
    );
    return coach.state() === 'writing' ? `${words} ${coach.step()}.` : words;
  });
}
