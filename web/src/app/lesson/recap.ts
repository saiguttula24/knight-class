import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { LineSteps } from './line';
import { LessonStore } from './store';
import { NAME, other, sayMove, sayWhoWrote } from './words';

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
  protected readonly opponent = computed(() => NAME[other(this.lesson().side)]);
  protected readonly isOwnGame = computed(() => this.store.coach().state !== 'saved');

  /** The lines the agent asked the engine about, with the move of the game they belong to */
  protected readonly tried = computed(() =>
    this.lesson().moments.flatMap(({ facts, explanation }) => explanation.tried.map((line) => ({ at: sayMove(facts.move), line }))),
  );
  protected readonly whoWrote = computed(() => {
    const coach = this.store.coach();
    const by = this.lesson().model ? 'coach' : 'engine';
    return coach.state === 'writing' ? `${sayWhoWrote(by, coach)} ${this.store.coachStep()}.` : sayWhoWrote(by, coach);
  });
}
