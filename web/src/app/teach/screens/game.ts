import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  model,
} from '@angular/core';
import type { View } from '../contract';
import { type InGame, isPupilToMove, picturesOf, positionOf } from '../course';
import { Letter, shortSeal, Table } from '../parts';
import { Switch } from '../switch';
import { Teacher } from '../teacher';
import { PATTERN, sayLastMove, sayPattern, sayPlace } from '../words';
import { ExplainedPanel } from './explained';
import { OpenedPanel } from './opened';

/** The board on the left, and on the right only what belongs to this moment */
@Component({
  selector: 'app-game',
  imports: [ExplainedPanel, Letter, OpenedPanel, Switch, Table],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './game.html',
  styleUrl: './game.css',
})
export class GameScreen {
  readonly course = input.required<InGame>();
  readonly view = model.required<View>();
  protected readonly teacher = inject(Teacher);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);

  protected readonly sayPattern = sayPattern;
  protected readonly PATTERN = PATTERN;
  protected readonly fen = computed(() => positionOf(this.course()));
  protected readonly isPupilToMove = computed(() => isPupilToMove(this.course()));
  protected readonly number = computed(() => shortSeal(this.course().sealed.seal));
  protected readonly place = computed(() => sayPlace(this.course()));
  protected readonly news = computed(() => sayLastMove(this.course().moves, this.course().start));

  private readonly picture = computed(() => {
    const course = this.course();
    return course.step === 'explained' ? picturesOf(course)[course.index] : undefined;
  });
  protected readonly lastMove = computed(() => {
    const course = this.course();
    if (course.step === 'explained') return this.picture()?.move.uci;
    return course.step === 'look-again' && course.tried
      ? course.tried.uci
      : course.moves.at(-1)?.uci;
  });
  protected readonly links = computed(() => {
    const course = this.course();
    const isAfter =
      course.step === 'seen' || (course.step === 'explained' && !this.picture()?.thought);
    return isAfter && !course.remark ? (course.chance?.links ?? []) : [];
  });
  /** What the opponent wanted: the way of the piece to its square */
  protected readonly arrows = computed(() => {
    const plan = this.picture()?.thought?.plan;
    return plan ? [plan] : [];
  });
  protected readonly guide = computed(() => {
    const course = this.course();
    if (course.step !== 'look-again' || course.help < 2) return undefined;
    return course.help === 2 ? course.chance.uci.slice(0, 2) : course.chance.uci;
  });
  protected readonly label = computed(() =>
    this.isPupilToMove() ? 'Chess board. It is your move.' : 'Chess board',
  );

  /** After the last hint there is nothing left to press, so the focus goes to the piece that has to move. */
  protected help(given: number): void {
    this.teacher.help();
    if (given < 2) return;
    const focus = () => this.host.querySelector<HTMLElement>('app-table [tabindex="0"]')?.focus();
    afterNextRender(focus, { injector: this.injector });
  }
}
