import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import type { MomentFacts } from '../../../../api/src/contract';
import { LineSteps } from '../text/line';
import { Words } from '../text/words';
import { Coach, type Topic } from './coach';

/** The visitor asks about a move, and the agent tries the one that is meant with the engine. */
@Component({
  selector: 'app-ask',
  imports: [LineSteps, Words],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ask.html',
  styleUrl: './ask.css',
})
export class Ask {
  readonly topic = input.required<Topic>();
  readonly facts = input.required<MomentFacts>();

  protected readonly coach = inject(Coach);
  protected readonly question = signal('');
  protected readonly exchanges = computed(() => this.coach.exchanges()[this.facts().ply] ?? []);
  protected readonly isWaiting = computed(() =>
    this.exchanges().some(({ answer, problem }) => !answer && !problem),
  );
  protected readonly left = computed(() => this.coach.status()?.left.questions ?? 0);
  protected readonly knownLines = computed(() => [this.facts().better, this.facts().played]);

  constructor() {
    void this.coach.load();
  }

  protected ask(event: Event): void {
    event.preventDefault();
    const question = this.question().trim();
    if (!question || this.isWaiting()) return;
    this.question.set('');
    void this.coach.ask(this.topic(), this.facts().ply, question);
  }
}
