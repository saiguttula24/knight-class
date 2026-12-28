import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
} from '@angular/core';
import type { MomentFacts } from '../../../../api/src/contract';
import { Ask } from '../coach/ask';
import { Coach } from '../coach/coach';
import { Explained } from '../coach/explained';
import { sayCheck } from '../coach/words';
import type { Task } from '../visit/task';

/** After a rescue, for those who want to know more: what went wrong in the game, and a question to the coach. */
@Component({
  selector: 'app-review',
  imports: [Ask, Explained],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-explained [facts]="facts()" [explanation]="explanation()" />
    @if (isWaiting()) {
      <p>The coach has finished writing.</p>
      <button type="button" class="button" (click)="isOpen.set(true)">
        Read the coach's words
      </button>
    } @else if (lesson(); as lesson) {
      <details>
        <summary>{{ sayCheck(lesson) }}</summary>
        @for (sentence of lesson.removed; track $index) {
          <p class="removed">
            <q>{{ sentence.text }}</q> {{ sentence.reason }}
          </p>
        }
        <ol>
          @for (step of lesson.steps; track $index) {
            <li>{{ step }}</li>
          }
        </ol>
      </details>
    } @else {
      <p role="status">{{ whoWrites() }}</p>
    }
    <app-ask [topic]="task().game" [facts]="facts()" />
    <a class="quiet" [href]="'#game/' + task().game.id">Go through the whole game</a>
  `,
  styleUrl: './review.css',
})
export class Review {
  readonly task = input.required<Task>();
  private readonly coach = inject(Coach);
  protected readonly sayCheck = sayCheck;

  /** The coach's lesson, if it is about this game and came through the check */
  protected readonly lesson = computed(() => {
    const lesson = this.coach.isAbout(this.task().game) ? this.coach.lesson() : undefined;
    return lesson?.model ? lesson : undefined;
  });
  private readonly moment = computed(() => this.lesson()?.moments[0]);
  /** If the coach was faster than the visitor, its words are there from the start. Otherwise they wait, because nobody likes a text that changes while they read it. */
  protected readonly isOpen = linkedSignal({
    source: this.task,
    computation: () => !!this.lesson(),
  });
  protected readonly isWaiting = computed(() => !!this.moment() && !this.isOpen());

  protected readonly facts = computed<MomentFacts>(
    () => (this.isOpen() && this.moment()?.facts) || this.task().point.facts!,
  );
  protected readonly explanation = computed(
    () => (this.isOpen() && this.moment()?.explanation) || this.task().point.words!,
  );
  protected readonly whoWrites = computed(() => {
    const [state, note] = [this.coach.state(), this.coach.note()];
    if (state === 'writing')
      return `Our code wrote this from the lines of the chess engine. The AI coach is writing, too. ${this.coach.step()}.`;
    return `${note} Our code wrote this from the lines of the chess engine.`.trim();
  });
}
