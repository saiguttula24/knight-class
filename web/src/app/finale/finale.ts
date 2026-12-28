import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Join } from '../join/join';
import { Kings } from '../kings/kings';
import { Visit } from '../visit/visit';
import { sayNext, sayRemember } from '../visit/words';
import { Ceremony } from './ceremony';
import { HomeScreenHint } from './home-screen';
import { Review } from './review';
import { Share } from './share';

/** After a rescue: one sentence to remember and the way to the next king. Everything else is one tap away. */
@Component({
  selector: 'app-finale',
  imports: [HomeScreenHint, Join, Review, Share],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (isSaid() && visit.isNewcomer()) {
      <app-join isFirst />
    } @else if (isSaid()) {
      @if (visit.isReviewing()) {
        <app-review [task]="task()" />
      } @else {
        <p class="remember serif"><strong>Remember</strong> {{ remember() }}</p>
      }
      <button type="button" class="button next" (click)="visit.next()">{{ next() }}</button>
      @if (!visit.isReviewing()) {
        @if (isSecond()) {
          <app-home-screen />
        }
        <div class="more">
          @if (task().point.facts) {
            <button type="button" class="quiet" (click)="visit.review()">What went wrong?</button>
          }
          <app-share />
          @if (isStranger()) {
            <a class="quiet" href="#add">Bring my own games</a>
          }
        </div>
      }
    }
  `,
  styleUrl: './finale.css',
})
export class Finale {
  protected readonly visit = inject(Visit);
  private readonly ceremony = inject(Ceremony);
  private readonly kings = inject(Kings);

  /** Has only saved kings of others so far */
  protected readonly isStranger = computed(() =>
    this.kings.shelf().every(({ isGuest }) => isGuest),
  );
  protected readonly isSecond = computed(
    () => this.kings.shelf().filter(({ wonBackAt }) => wonBackAt).length === 2,
  );
  protected readonly isSaid = computed(() => this.ceremony.act() === 'words');
  protected readonly task = computed(() => this.visit.attempt()!.task);
  protected readonly remember = computed(() => sayRemember(this.task().point));
  protected readonly next = computed(() => sayNext(this.visit.following()));
}
