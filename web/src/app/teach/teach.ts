import {
  afterNextRender,
  ApplicationRef,
  ChangeDetectionStrategy,
  Component,
  computed,
  DOCUMENT,
  effect,
  ElementRef,
  inject,
  signal,
  untracked,
  ViewEncapsulation,
} from '@angular/core';
import { isCalm } from '../king/movements';
import type { View } from './contract';
import type { Course } from './course';
import { GameScreen } from './screens/game';
import { ReadingScreen } from './screens/reading';
import { StartScreen } from './screens/start';
import { WrittenScreen } from './screens/written';
import { Speaker } from './speaker';
import { Switch } from './switch';
import { Teacher } from './teacher';

/** Steps that share a picture. Between two pictures the page fades, within one only the words change. */
const PICTURE: Record<Course['step'], string> = {
  start: 'start',
  reading: 'reading',
  written: 'note',
  playing: 'board',
  'look-again': 'board',
  seen: 'board',
  'no-chance': 'board',
  opened: 'letter',
  explained: 'lesson',
};
/** When all games are read, their lines find a new order. */
const pictureOf = (course: Course): string =>
  course.step === 'reading' && course.result ? 'read' : PICTURE[course.step];
/** Milliseconds. After that, the words appear also without their font. */
const PATIENCE = 1200;
/** Before the game it is night. When it begins, the day dawns. */
const NIGHT = ['start', 'reading', 'read', 'note'];

/** The opponent that plays to teach: seven steps that tell one story */
@Component({
  selector: 'app-root',
  imports: [GameScreen, ReadingScreen, Speaker, StartScreen, Switch, WrittenScreen],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  templateUrl: './teach.html',
  styleUrl: './teach.css',
  host: { '[class.waiting-for-letters]': '!hasLetters()' },
})
export class Teach {
  protected readonly teacher = inject(Teacher);
  private readonly app = inject(ApplicationRef);
  private readonly page = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** What is on the screen. It follows the course, and between two pictures it takes a moment. */
  protected readonly shown = signal<Course>(this.teacher.course());
  protected readonly view = signal<View>('3d');
  protected readonly picture = computed(() => pictureOf(this.shown()));
  protected readonly hasBoard = computed(() => ['board', 'lesson'].includes(this.picture()));
  /** Nothing is written before the font is there, so no line jumps. */
  protected readonly hasLetters = signal(false);

  constructor() {
    this.page.title = 'Knight Class: the opponent that plays to teach';
    afterNextRender(() => {
      const show = () => this.hasLetters.set(true);
      this.page.fonts.load('500 1em "Instrument Sans Variable"').then(show, show);
      setTimeout(show, PATIENCE);
    });
    effect(() => {
      const course = this.teacher.course();
      untracked(() => this.show(course));
    });
    effect(() => {
      const root = this.page.documentElement;
      root.dataset['light'] = NIGHT.includes(this.picture()) ? 'night' : 'dawn';
      // The bar of a phone gets the color of the ground, and only the styles know that one.
      const ground = getComputedStyle(root).getPropertyValue('--ground');
      this.page.querySelector('meta[name=theme-color]')?.setAttribute('content', ground);
    });
  }

  private show(course: Course): void {
    const before = this.shown();
    const isSamePicture = pictureOf(before) === pictureOf(course);
    if (isSamePicture && before.step === course.step) return this.shown.set(course);
    const change = () => {
      this.shown.set(course);
      this.app.tick();
      if (course.step !== 'look-again') this.arrive();
    };
    if (isSamePicture || isCalm() || !this.page.startViewTransition)
      return void queueMicrotask(change);
    // The next step can come in the middle of this fade, and then it only ends early.
    this.page.startViewTransition(change).ready.catch(() => {});
  }

  /** Every step begins at the top, with the focus on its headline. */
  private arrive(): void {
    this.page.defaultView?.scrollTo({ top: 0, behavior: 'instant' });
    this.host.nativeElement.querySelector('h1')?.focus({ preventScroll: true });
  }
}
