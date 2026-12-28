import {
  afterNextRender,
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  viewChild,
} from '@angular/core';
import type { Site } from '../games/game';
import type { Player } from '../games/players';
import { Kings } from '../kings/kings';
import { Visit } from '../visit/visit';
import { sayNames, sayPlace, sayPlayer, sayProblem, sayWhatWorks } from './words';

/** Brings the games of the visitor. Right after the first king it asks where they play, and then for one thing only: the name. */
@Component({
  selector: 'app-join',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './join.html',
  styleUrl: './join.css',
})
export class Join {
  /** Right after the very first king */
  readonly isFirst = input(false, { transform: booleanAttribute });

  private readonly kings = inject(Kings);
  protected readonly visit = inject(Visit);
  private readonly injector = inject(Injector);
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');

  protected readonly sayPlayer = sayPlayer;
  protected readonly now = Date.now();
  protected readonly names = computed(() => sayNames(this.kings.players()));

  protected readonly site = signal<Site | undefined>(undefined);
  protected readonly entry = signal('');
  /** Players with the same name on both sites */
  protected readonly choices = signal<Player[]>([]);
  protected readonly problem = signal('');
  protected readonly isBusy = signal(false);
  protected readonly place = computed(() => sayPlace(this.site()));
  protected readonly works = computed(() => sayWhatWorks(this.site()));

  protected ask(site: Site): void {
    this.site.set(site);
    afterNextRender(() => this.field()?.nativeElement.focus(), { injector: this.injector });
  }

  protected goBack(): void {
    this.site.set(undefined);
    this.choices.set([]);
    this.problem.set('');
  }

  protected async find(event: Event): Promise<void> {
    event.preventDefault();
    const text = this.entry().trim();
    if (this.isBusy()) return;
    this.problem.set('');
    this.isBusy.set(true);
    const found = await this.kings.enter(text, this.site());
    this.isBusy.set(false);
    if (found.kind === 'stopped') return;
    if (found.kind === 'problem') return this.problem.set(sayProblem(found.problem, text));
    if (found.kind === 'choose') return this.choices.set(found.players);
    if (found.kings === 0)
      return this.problem.set(
        'No lost game lately. Come back after the next one, or play a game here.',
      );
    this.visit.goOn(found.id);
  }

  protected choose(player: Player): void {
    void this.kings.add(player);
    this.visit.goOn();
  }
}
