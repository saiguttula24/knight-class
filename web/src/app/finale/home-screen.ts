import { ChangeDetectionStrategy, Component, inject, Injectable, signal } from '@angular/core';

/** What some browsers offer when a page can live on the home screen */
interface InstallEvent extends Event {
  prompt(): Promise<unknown>;
}

const KEY = 'home-screen';

/** Whether the page can move to the home screen of this phone, and how. The browser tells it once, soon after the page has opened. */
@Injectable({ providedIn: 'root' })
export class HomeScreen {
  readonly offer = signal<InstallEvent | undefined>(undefined);
  private readonly isPhone = matchMedia('(pointer: coarse)').matches;
  private readonly isThere = matchMedia('(display-mode: standalone)').matches;
  readonly isApple = this.isPhone && /iPhone|iPad|Macintosh/.test(navigator.userAgent);

  constructor() {
    addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      if (this.isPhone) this.offer.set(event as InstallEvent);
    });
  }

  /** True only once in a lifetime. After that, nobody hears of it again. */
  takeTurn(): boolean {
    if (this.isThere || !(this.isApple || this.offer())) return false;
    try {
      if (localStorage.getItem(KEY)) return false;
      localStorage.setItem(KEY, 'seen');
      return true;
    } catch {
      // A browser that keeps nothing would say it again and again.
      return false;
    }
  }
}

/** Once, after the second king: how the page gets to the home screen */
@Component({
  selector: 'app-home-screen',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (isShown) {
      @if (screen.offer(); as offer) {
        <button type="button" class="quiet" (click)="offer.prompt()">
          Put Knight Class on your home screen
        </button>
      } @else {
        <p>
          To find your kings again, tap the share sign of the browser and then “Add to Home Screen”.
        </p>
      }
    }
  `,
  styles: ':host:empty { display: none }',
})
export class HomeScreenHint {
  protected readonly screen = inject(HomeScreen);
  protected readonly isShown = this.screen.takeTurn();
}
