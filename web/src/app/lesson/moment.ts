import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { readMove } from '../../../../api/src/chess';
import { MoveButton } from '../text/move-button';
import { numberOf } from '../text/moves-in-text';
import { Words } from '../text/words';
import { Ask } from './ask';
import { LineSteps } from './line';
import { lastTry, wrongTries } from './steps';
import { LessonStore } from './store';
import { MARK_NAME, NAME, sayLoss, sayNotAMove, sayShown, sayTriedByCoach, sayTry, sayWhoWrote } from './words';

/** One moment of the lesson: the question, the pupil's own tries, then the explanation. */
@Component({
  selector: 'app-moment',
  imports: [Ask, LineSteps, MoveButton, Words],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './moment.html',
  styleUrl: './moment.css',
})
export class MomentPanel {
  protected readonly store = inject(LessonStore);
  protected readonly typed = signal('');
  protected readonly typedProblem = signal('');

  protected readonly moment = computed(() => this.store.moment()!);
  protected readonly facts = computed(() => this.moment().facts);
  protected readonly explanation = computed(() => this.moment().explanation);
  protected readonly step = this.store.step;
  protected readonly isLast = computed(() => this.store.current() === this.store.moments().length - 1);

  protected readonly number = computed(() => numberOf(this.facts().move));
  protected readonly markName = computed(() => MARK_NAME[this.facts().mark]);
  protected readonly pupil = computed(() => NAME[this.facts().move.color]);
  protected readonly loss = computed(() => sayLoss(this.facts()));
  protected readonly whoWrote = computed(() => sayWhoWrote(this.explanation().by, this.store.coach()));

  protected readonly sayTriedByCoach = sayTriedByCoach;
  protected readonly tried = computed(() => lastTry(this.step()));
  /** What the pupil hears about the last try, or about the answer that was shown */
  protected readonly verdict = computed(() => {
    const [tried, step] = [this.tried(), this.step()];
    if (step.solved === 'shown' || !tried) return sayShown(this.facts());
    return sayTry(tried, this.facts(), wrongTries(step) - 1);
  });
  /** The same for screen readers, in one place that is always on the page */
  protected readonly spoken = computed(() => {
    const step = this.step().step;
    if (step === 'question') return this.store.isAway() ? '' : `Your move. Find a better move for ${this.pupil()}.`;
    return step === 'checking' ? 'The engine looks at your move.' : this.verdict();
  });
  protected readonly verdictLines = computed(() => {
    const tried = this.tried();
    return tried ? [tried.line, this.facts().better] : [this.facts().better];
  });
  protected readonly problemLines = computed(() => [this.facts().played, ...this.explanation().tried, this.facts().better]);
  protected readonly betterLines = computed(() => [this.facts().better, ...this.explanation().tried, this.facts().played]);

  protected playTyped(event: Event): void {
    event.preventDefault();
    const text = this.typed().trim();
    if (!text) return;
    const uci = readMove(this.facts().move.before, text);
    if (!uci) return this.typedProblem.set(sayNotAMove(text));
    this.typed.set('');
    this.typedProblem.set('');
    void this.store.tryMove(uci);
  }

  protected next(): void {
    this.store.goTo(this.store.current() + 1);
  }
}
