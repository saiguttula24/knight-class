import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { type Explained, picturesOf } from '../course';
import { HopeLine } from '../hope-line';
import { Teacher } from '../teacher';
import { PATTERN, sayIdea } from '../words';

/** The game once more, with the thought behind every move of the opponent */
@Component({
  selector: 'app-explained',
  imports: [HopeLine],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './explained.html',
  styleUrl: './explained.css',
  host: {
    '(document:keydown.arrowLeft)': 'walkWithKey($event, -1)',
    '(document:keydown.arrowRight)': 'walkWithKey($event, 1)',
  },
})
export class ExplainedPanel {
  readonly course = input.required<Explained>();
  protected readonly teacher = inject(Teacher);

  protected readonly pictures = computed(() => picturesOf(this.course()));
  protected readonly picture = computed(() => this.pictures()[this.course().index]);
  protected readonly isLast = computed(() => this.course().index === this.pictures().length - 1);
  protected readonly hopes = computed(() => this.course().thoughts.map(({ hope }) => hope));
  protected readonly looked = computed(() =>
    this.course().thoughts.reduce((sum, { looked }) => sum + looked, 0),
  );
  protected readonly idea = computed(() => sayIdea(this.course()));
  protected readonly next = computed(
    () => PATTERN[this.teacher.nextGoal(this.course().report.habits)],
  );

  protected walkWithKey(event: Event, by: number): void {
    if ((event.target as HTMLElement).closest('app-table, input')) return;
    event.preventDefault();
    this.teacher.walk(by);
  }
}
