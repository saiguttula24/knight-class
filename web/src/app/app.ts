import {
  afterNextRender,
  ApplicationRef,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  untracked,
  viewChild,
} from '@angular/core';
import { About } from './about/about';
import { Address } from './address';
import { Board } from './board/board';
import { Curve } from './curve/curve';
import { Duel } from './duel/duel';
import { Ceremony } from './finale/ceremony';
import { Finale } from './finale/finale';
import { First } from './first/first';
import { Ears } from './hear/ears';
import { Home } from './home/home';
import { Join } from './join/join';
import { Kings } from './kings/kings';
import { LessonPanel } from './lesson/lesson';
import { LessonStore } from './lesson/store';
import { MatchPanel } from './match/match-panel';
import { Playing } from './match/playing';
import { Piece } from './pieces/piece';
import { Save } from './save/save';
import { Scene } from './scene';
import { SoundButton } from './sound/sound-button';
import { Shown } from './text/shown';
import { Visit } from './visit/visit';

const TITLE = document.title;
/** Keys that belong to the thing that has the focus, not to the game on the board */
const HAS_OWN_ARROWS = 'input, textarea, select, [role="slider"], app-board, app-line';

/** One board that never moves. Every page changes only what it shows and the words around it. */
@Component({
  selector: 'app-root',
  imports: [
    About,
    Board,
    Curve,
    Duel,
    Finale,
    First,
    Home,
    Join,
    LessonPanel,
    MatchPanel,
    Piece,
    Save,
    SoundButton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
  styleUrl: './app.css',
  host: {
    '(document:keydown.arrowLeft)': 'walk($event, -1)',
    '(document:keydown.arrowRight)': 'walk($event, 1)',
    '(document:keydown.escape)': 'shown.clear()',
  },
})
export class App {
  protected readonly visit = inject(Visit);
  protected readonly scene = inject(Scene);
  protected readonly lesson = inject(LessonStore);
  protected readonly ceremony = inject(Ceremony);
  protected readonly shown = inject(Shown);
  private readonly playing = inject(Playing);
  private readonly kings = inject(Kings);
  private readonly address = inject(Address);
  private readonly stage = viewChild.required<ElementRef<HTMLElement>>('stage');
  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');

  protected readonly screen = this.visit.screen;
  protected readonly act = this.ceremony.act;
  protected readonly isInside = computed(() => !['first', 'home'].includes(this.screen()));
  protected readonly moments = computed(() => this.lesson.moments().map(({ facts }) => facts));
  protected readonly duel = this.scene.duel;
  /** On the way into the board, until the two kings fill it */
  protected readonly isClose = computed(
    () => this.screen() === 'finale' && this.duel() !== undefined,
  );

  protected readonly back = computed(() => (this.kings.shelf().length > 0 ? 'Your kings' : 'Back'));

  constructor() {
    inject(Ears);
    this.listenBeforeTheBoard();
    let last = this.screen();
    effect(() => {
      const screen = this.screen();
      if (screen === last) return;
      last = screen;
      untracked(() => this.arrive());
    });
    effect(() => {
      document.title = this.isInside()
        ? `${this.scene.words().title.replace(/\.$/, '')} · Knight Class`
        : TITLE;
    });
  }

  protected play(uci: string): void {
    const isNewGame = this.screen() === 'home' && !this.visit.attempt();
    if (isNewGame) {
      this.playing.begin('easy', 'white');
      this.address.go({ page: 'match' });
    }
    if (this.screen() === 'match') void this.playing.play(uci);
    else if (this.screen() === 'lesson') void this.lesson.tryMove(uci);
    else this.visit.play(uci);
  }

  /** The address can be the one of the shelf already, for example after the very first king. */
  protected leave(event: Event): void {
    event.preventDefault();
    this.visit.goHome();
  }

  protected walk(event: Event, by: 1 | -1): void {
    if (this.lesson.page() !== 'lesson' || (event.target as HTMLElement).closest(HAS_OWN_ARROWS))
      return;
    event.preventDefault();
    this.lesson.walk(by);
  }

  /** A hand on the board stops everything that moves there by itself, and the same touch can already pick up a piece. */
  private listenBeforeTheBoard(): void {
    const page = inject(ApplicationRef);
    const end = new AbortController();
    inject(DestroyRef).onDestroy(() => end.abort());
    const touch = () => {
      this.shown.clear();
      this.visit.touch();
      // The board has to know the new position before it hears of this touch.
      page.tick();
    };
    afterNextRender(() => {
      const options = { capture: true, signal: end.signal };
      this.stage().nativeElement.addEventListener('pointerdown', touch, options);
      this.stage().nativeElement.addEventListener('keydown', touch, options);
    });
  }

  /** A new page starts at its top, with the focus on its heading. Only somebody who is playing keeps it on the board. */
  private arrive(): void {
    this.shown.clear();
    const isAfterAGame = this.screen() === 'match' && this.playing.state().phase === 'over';
    if (isAfterAGame) this.playing.again();
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: 'instant' });
      const isPlaying =
        this.screen() === 'rescue' && this.stage().nativeElement.contains(document.activeElement);
      if (!isPlaying) this.title().nativeElement.focus({ preventScroll: true });
    });
  }
}
