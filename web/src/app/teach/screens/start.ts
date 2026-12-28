import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import type { Player } from '../../games/players';
import { sayPlayer } from '../../join/words';
import { Teacher } from '../teacher';

/** The idea in two sentences, and one field to begin */
@Component({
  selector: 'app-start',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './start.html',
  styleUrl: './start.css',
})
export class StartScreen {
  protected readonly teacher = inject(Teacher);
  private readonly injector = inject(Injector);
  protected readonly typed = signal('');
  protected readonly hasLight = signal(false);
  protected readonly now = Date.now();
  protected readonly sayPlayer = sayPlayer;
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');
  private readonly question = viewChild<ElementRef<HTMLElement>>('question');

  protected async read(event: Event): Promise<void> {
    event.preventDefault();
    if (this.teacher.isLooking()) return;
    await this.teacher.readGamesOf(this.typed());
    this.goOn();
  }

  protected async choose(player: Player): Promise<void> {
    await this.teacher.choose(player);
    this.goOn();
  }

  protected askAgain(): void {
    this.teacher.restart();
    this.goOn();
  }

  /** If the page is still here, it has a question: which player it is, or once more the name. */
  private goOn(): void {
    if (this.teacher.course().step !== 'start') return;
    const focus = () => (this.question() ?? this.field())?.nativeElement.focus();
    afterNextRender(focus, { injector: this.injector });
  }
}
