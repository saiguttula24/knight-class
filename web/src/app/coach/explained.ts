import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { Explanation, Line, MomentFacts } from '../../../../api/src/contract';
import { sayLoss, sayTriedByCoach } from '../lesson/words';
import { LineSteps } from '../text/line';
import { Words } from '../text/words';

/** Why a move was a problem and what was better. Every move in the text can be pressed and is shown on the board. */
@Component({
  selector: 'app-explained',
  imports: [LineSteps, Words],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section>
      <h3>What went wrong</h3>
      <p><app-words [text]="explanation().problem" [lines]="problemLines()" /> {{ loss() }}</p>
      <app-line
        [line]="facts().played"
        label="What can follow after the move of the game, move by move"
      />
    </section>
    <section>
      <h3>Better</h3>
      <p><app-words [text]="explanation().better" [lines]="betterLines()" /></p>
      <app-line [line]="facts().better" label="The better line, move by move" />
    </section>
    @for (line of explanation().tried; track $index) {
      <section>
        <h3>{{ $first ? 'Other moves you might think of' : '' }}</h3>
        <p><app-words [text]="sayTried(line)" [lines]="[line]" /></p>
        <app-line [line]="line" label="A line the coach tried, move by move" />
      </section>
    }
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 1.25rem;
    }
    section {
      display: grid;
      gap: 0.25em;
    }
    h3:empty {
      display: none;
    }
  `,
})
export class Explained {
  readonly facts = input.required<MomentFacts>();
  readonly explanation = input.required<Explanation>();

  protected readonly loss = computed(() => sayLoss(this.facts()));
  protected readonly problemLines = computed(() => [
    this.facts().played,
    ...this.explanation().tried,
    this.facts().better,
  ]);
  protected readonly betterLines = computed(() => [
    this.facts().better,
    ...this.explanation().tried,
    this.facts().played,
  ]);
  protected readonly sayTried = (line: Line): string => sayTriedByCoach(line, this.facts());
}
