import { computed, effect, inject, Injectable, untracked } from '@angular/core';
import { Playing } from '../match/playing';
import { Sound } from '../sound/sound';
import { Visit } from '../visit/visit';
import { type Heard, soundBetween } from './heard';

/** Lets everybody hear what happens on the board. It has to be asked for once, and then it listens by itself. */
@Injectable({ providedIn: 'root' })
export class Ears {
  private readonly visit = inject(Visit);
  private readonly playing = inject(Playing);

  private readonly heard = computed<Heard | undefined>(() => {
    if (this.visit.screen() === 'match')
      return {
        game: this.playing.match(),
        fen: this.playing.state().fen,
        good: 0,
        isStopped: false,
      };
    const attempt = this.visit.attempt();
    if (!attempt) return undefined;
    const { fen, good, stop } = attempt.state();
    return { game: attempt, good, fen: stop?.answer.moves[0].before ?? fen, isStopped: !!stop };
  });

  constructor() {
    const sound = inject(Sound);
    let before: Heard | undefined;
    effect(() => {
      const now = this.heard();
      const played = now && soundBetween(before, now);
      before = now;
      if (played) untracked(() => sound.play(...played));
    });
    effect(() => {
      if (this.visit.attempt()?.isFound()) untracked(() => sound.play('stand'));
    });
  }
}
