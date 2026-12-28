import { computed, effect, inject, Injectable, untracked } from '@angular/core';
import { AFTER_A_FALL, isCalm, LANDING } from '../king/movements';
import { Playing } from '../match/playing';
import { Sound } from '../sound/sound';
import { Film, type Picture } from '../visit/film';
import { Visit } from '../visit/visit';

/**
 * The end of a rescue, and of a whole game that was won here. last-move: it stays on the board for a moment. closer: the
 * page goes closer until four squares fill the board. fall: the other king falls. rise: the crash throws ours up, if it
 * was lying there. words: it stands, and everything is said.
 */
export type Act = 'last-move' | 'closer' | 'fall' | 'rise' | 'words';

/** Milliseconds. If an open position was saved, nobody gives up, and the other king stays on his feet. */
const actsOf = (isHeld: boolean): Picture<Act>[] => [
  { view: 'last-move', time: 700 },
  { view: 'closer', time: 460 },
  ...(isHeld ? [] : [{ view: 'fall' as const, time: AFTER_A_FALL }]),
  { view: 'rise', time: LANDING },
];

@Injectable({ providedIn: 'root' })
export class Ceremony {
  private readonly visit = inject(Visit);
  private readonly playing = inject(Playing);
  private readonly film = new Film<Act>();
  private readonly isOver = computed(() => {
    const screen = this.visit.screen();
    return screen === 'finale' || (screen === 'match' && this.playing.state().result === 'won');
  });
  readonly act = computed<Act | undefined>(() =>
    this.isOver() ? (this.film.now() ?? 'words') : undefined,
  );

  readonly isHeld = computed(
    () => this.visit.screen() === 'finale' && this.visit.attempt()?.state().ending?.kind === 'held',
  );

  constructor() {
    const sound = inject(Sound);
    effect(() => {
      const isOver = this.isOver();
      untracked(() => {
        this.film.cut();
        if (!isOver) return;
        if (isCalm()) return sound.play('stand');
        void this.film.show(actsOf(this.isHeld()));
      });
    });
    effect(() => {
      const act = this.act();
      untracked(() => {
        // Both sounds wait by themselves until the king hits the ground.
        if (act === 'fall') sound.play('fall');
        if (act === 'rise') sound.play('stand');
      });
    });
  }

  /** For those who have seen it before. The tap that made the last move is still on its way here, and it does not count. */
  skip(): void {
    if (this.act() !== 'last-move') this.film.cut();
  }
}
