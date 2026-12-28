import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Address, type Place } from '../address';
import { toLink } from '../kings/link';
import type { Task } from '../visit/task';
import { Visit } from '../visit/visit';

const TEXT = 'Can you save this king?';

/** Sends the king on the board to somebody. The link has the moves in it and no names. */
@Component({
  selector: 'app-share',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" class="quiet" (click)="share()">Send it to a friend</button>
    <span aria-live="polite">{{ says() }}</span>
    @if (link(); as address) {
      <input
        readonly
        aria-label="Link to this king"
        [value]="address"
        (focus)="$any($event.target).select()"
      />
    }
  `,
  styles: `
    span:not(:empty) {
      margin-left: 0.75em;
    }
    input {
      width: 100%;
      min-height: var(--press);
      padding: 0 0.75em;
      border: 0;
      background: var(--light);
      color: var(--ink);
    }
  `,
})
export class Share {
  private readonly address = inject(Address);
  private readonly visit = inject(Visit);
  protected readonly says = signal('');
  /** Shown for copying by hand if the browser does not let us */
  protected readonly link = signal('');

  protected async share(): Promise<void> {
    const task = this.visit.task();
    if (!task) return;
    const url = this.address.shareable(this.placeOf(task));
    if (matchMedia('(pointer: coarse)').matches && navigator.share)
      return void navigator.share({ text: TEXT, url }).catch(() => undefined);
    try {
      await navigator.clipboard.writeText(`${TEXT} ${url}`);
      this.says.set('Link copied.');
    } catch {
      this.says.set('Copy this link:');
      this.link.set(url);
    }
  }

  private placeOf({ kind, game, point }: Task): Place {
    const isOurs = kind === 'day' || kind === 'famous';
    return isOurs ? this.address.place() : { page: 'friend', code: toLink(game, point.ply) };
  }
}
