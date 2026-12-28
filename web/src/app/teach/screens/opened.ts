import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  viewChild,
} from '@angular/core';
import type { LetterState } from '../contract';
import type { Opened } from '../course';
import { Fold } from '../fold';
import { isUntouched, Letter, sealedText, shortSeal } from '../parts';
import { Teacher } from '../teacher';
import { WholeNumber } from '../whole-number';
import { sayEnding, sayScore, sayWhen } from '../words';

/** Milliseconds. The letter comes to the table first, and then its seal breaks. */
const ARRIVES = 650;

/** The note is opened, and its number is calculated again in front of the pupil. */
@Component({
  selector: 'app-opened',
  imports: [Fold, Letter, WholeNumber],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './opened.html',
  styleUrl: './opened.css',
})
export class OpenedPanel {
  readonly course = input.required<Opened>();
  protected readonly teacher = inject(Teacher);
  protected readonly sayWhen = sayWhen;

  private readonly injector = inject(Injector);
  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');

  protected readonly sealed = computed(() => this.course().sealed);
  protected readonly number = computed(() => shortSeal(this.sealed().seal));
  protected readonly ending = computed(() => sayEnding(this.course()));
  protected readonly score = computed(() => sayScore(this.teacher.book().score()));
  protected readonly text = computed(() => sealedText(this.sealed()));

  protected readonly state = signal<LetterState>('sealed');
  /** The answer of the calculation. Undefined until it is there. */
  protected readonly fits = signal<boolean | undefined>(undefined);
  protected readonly isCopied = signal(false);

  constructor() {
    const timer = setTimeout(() => this.state.set('open'), ARRIVES);
    inject(DestroyRef).onDestroy(() => clearTimeout(timer));
  }

  protected async settle(): Promise<void> {
    if (this.state() !== 'open') return;
    this.fits.set(await isUntouched(this.sealed()));
    const focus = () => this.title().nativeElement.focus({ preventScroll: true });
    afterNextRender(focus, { injector: this.injector });
  }

  protected async copy(): Promise<void> {
    await navigator.clipboard.writeText(this.text());
    this.isCopied.set(true);
  }
}
