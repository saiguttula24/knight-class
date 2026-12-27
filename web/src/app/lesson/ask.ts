import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Words } from '../text/words';
import { LineSteps } from './line';
import { LessonStore } from './store';

/** The pupil asks about the moment on the page, and the agent tries the move that is meant with the engine. */
@Component({
  selector: 'app-ask',
  imports: [LineSteps, Words],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ask.html',
  styleUrl: './ask.css',
})
export class Ask {
  protected readonly store = inject(LessonStore);
  protected readonly question = signal('');

  private readonly facts = computed(() => this.store.moment()!.facts);
  protected readonly exchanges = computed(() => this.store.exchanges()[this.facts().ply] ?? []);
  protected readonly isWaiting = computed(() => this.exchanges().some(({ answer, problem }) => !answer && !problem));
  protected readonly left = computed(() => this.store.status()?.left.questions ?? 0);
  protected readonly knownLines = computed(() => [this.facts().better, this.facts().played]);

  protected ask(event: Event): void {
    event.preventDefault();
    const question = this.question().trim();
    if (!question || this.isWaiting()) return;
    this.question.set('');
    void this.store.ask(question);
  }
}
