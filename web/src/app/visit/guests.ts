import { computed, effect, inject, Injectable, resource, signal, untracked } from '@angular/core';
import { Address, type Place } from '../address';
import { Kings } from '../kings/kings';
import { fromLink } from '../kings/link';
import { famousKings, kingOfTheDay } from '../kings/ours';
import { Stockfish } from '../rescue/stockfish';
import { lookAtMove } from '../rescue/turning-point';
import { dayOf } from './next';
import { type Task, taskOfOurs } from './task';

/** Whoever comes here first may never have seen the very first king. */
const AWAY: Place['page'][] = ['day', 'famous', 'friend'];

/** Kings that do not lie on the shelf: the king of the day, the famous ones, and one that a friend has sent */
@Injectable({ providedIn: 'root' })
export class Guests {
  private readonly place = inject(Address).place;
  private readonly kings = inject(Kings);
  private readonly engine = inject(Stockfish);
  readonly today = signal(dayOf(Date.now()));

  /** The very first king of a visitor is there at once, and nothing else has to be loaded for it. */
  private readonly isNeeded = computed(
    () => this.kings.shelf().length > 0 || AWAY.includes(this.place().page),
  );

  private readonly king = resource({
    params: () => {
      const place = this.place();
      if (place.page === 'day') return place.day;
      return this.isNeeded() ? this.today() : undefined;
    },
    loader: ({ params }) => kingOfTheDay(params),
  });
  readonly ofTheDay = computed<Task | undefined>(() =>
    this.king.hasValue() ? taskOfOurs('day', this.king.value()) : undefined,
  );

  private readonly known = resource({
    params: () => (this.isNeeded() ? true : undefined),
    loader: () => famousKings(),
  });
  readonly famous = computed<Task[]>(() =>
    this.known.hasValue() ? this.known.value().map((king) => taskOfOurs('famous', king)) : [],
  );

  /** The game in the link. It is there at once, before the engine knows what to think about it. */
  readonly sent = computed(() => {
    const place = this.place();
    return place.page === 'friend' ? fromLink(place.code) : undefined;
  });
  private readonly point = resource({
    params: () => this.sent(),
    loader: ({ params: { game, ply }, abortSignal }) =>
      lookAtMove(game, ply, this.engine.look, { signal: abortSignal }),
  });
  readonly fromAFriend = computed<Task | undefined>(() => {
    const [sent, point] = [this.sent(), this.point.hasValue() ? this.point.value() : undefined];
    return sent && point && { kind: 'friend', game: sent.game, point };
  });

  /** The king of today and the famous ones are on their way. */
  readonly isLoading = computed(() => this.king.isLoading() || this.known.isLoading());

  constructor() {
    // The connection may be back, and nobody should have to load the whole page once more.
    effect(() => {
      this.place();
      untracked(() => {
        for (const kings of [this.king, this.known]) if (kings.error()) kings.reload();
      });
    });
  }

  /** Why the king of this page cannot be shown */
  readonly problem = computed(() => {
    const place = this.place();
    if (place.page === 'friend' && !this.sent())
      return 'This link is not complete. Ask your friend to send it again.';
    if (place.page === 'friend') return this.point.error()?.message;
    if (place.page === 'day') return this.king.error()?.message;
    if (place.page !== 'famous') return undefined;
    const isUnknown =
      this.known.hasValue() && !this.famous().some(({ ours }) => ours!.id === place.id);
    return isUnknown ? 'Nobody knows this king any more.' : this.known.error()?.message;
  });
}
