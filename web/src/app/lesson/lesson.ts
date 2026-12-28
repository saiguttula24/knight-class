import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { NAME } from '../../../../api/src/chess/words';
import { Kings } from '../kings/kings';
import { MomentPanel } from './moment';
import { Recap } from './recap';
import { LessonStore } from './store';

/** Next to the board of the whole game: what the engine is doing, then the moments one by one, then the look back. */
@Component({
  selector: 'app-lesson',
  imports: [MomentPanel, Recap],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './lesson.html',
  styleUrl: './lesson.css',
})
export class LessonPanel {
  protected readonly store = inject(LessonStore);
  private readonly kings = inject(Kings);
  protected readonly pupil = computed(() => NAME[this.store.side()]);
  protected readonly hasKings = computed(() => this.kings.shelf().length > 0);
}
