import {
  computed,
  DestroyRef,
  effect,
  inject,
  Injectable,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { Address, type Place } from '../address';
import { Coach } from '../coach/coach';
import type { ShelfKing } from '../kings/king';
import { Kings } from '../kings/kings';
import { firstKing } from '../kings/ours';
import { Stockfish } from '../rescue/stockfish';
import { Attempt } from './attempt';
import { Guests } from './guests';
import { dayOf, type Offer, offerNext, stayOrChange } from './next';
import { sameTask, type Task, taskOfKing, taskOfOurs } from './task';

export type Screen = 'first' | 'home' | 'rescue' | 'finale' | 'join' | 'match' | 'lesson' | 'about';

/** On these pages a king is on the board. */
const AT_THE_BOARD: Place['page'][] = ['home', 'king', 'day', 'famous', 'friend'];
/** Milliseconds to be happy about a king that stands again, before the next one follows by itself */
const PAUSE = 2100;

/** Which king is on the board, and what comes next. */
@Injectable({ providedIn: 'root' })
export class Visit {
  private readonly address = inject(Address);
  private readonly kings = inject(Kings);
  private readonly guests = inject(Guests);
  private readonly coach = inject(Coach);
  private readonly engine = inject(Stockfish);

  /** The king that the visitor has chosen on the shelf */
  private readonly chosen = this.untilThePlaceChanges<string>();
  /** From the first move on, nothing that happens on the shelf takes the king from the board. */
  private readonly held = this.untilThePlaceChanges<Task>();
  private readonly isTouched = this.untilThePlaceChanges<boolean>();
  private readonly failure = this.untilThePlaceChanges<string>();
  /** A move that somebody made before the engine was awake */
  readonly early = this.untilThePlaceChanges<string>();

  /** What the page with the shelf puts on the board */
  private readonly offer = computed(() =>
    offerNext(this.kings.shelf(), this.guests.ofTheDay(), this.guests.famous()),
  );
  /** What comes after the king on the board, also if that one was too hard */
  readonly following = computed(() =>
    offerNext(
      this.kings.shelf(),
      this.guests.ofTheDay(),
      this.guests.famous(),
      this.task()?.game.id,
    ),
  );

  /** The king of the shelf that is on the board */
  readonly king = linkedSignal<
    { place: Place; id?: string; shelf: ShelfKing[]; offered?: ShelfKing },
    ShelfKing | undefined
  >({
    source: () => {
      const [place, offer] = [this.address.place(), this.offer()];
      const id = place.page === 'king' ? place.id : this.chosen();
      return {
        place,
        id,
        shelf: this.kings.shelf(),
        offered: offer.kind === 'king' ? offer.king : undefined,
      };
    },
    computation: ({ place, id, shelf, offered }, previous) => {
      if (id) return shelf.find(({ game }) => game.id === id);
      if (place.page !== 'home') return undefined;
      const current = previous?.source.place === place ? previous.value : undefined;
      return stayOrChange(current, offered, shelf, !!untracked(this.isTouched));
    },
  });

  private readonly wanted = linkedSignal<{ place: Place; task?: Task }, Task | undefined>({
    source: () => ({ place: this.address.place(), task: this.findTask() }),
    // Whoever reads something else in between finds the same king when they come back.
    computation: ({ place, task }, previous) =>
      AT_THE_BOARD.includes(place.page) ? task : previous?.value,
  });
  readonly task = computed(() => this.held() ?? this.wanted(), { equal: sameTask });
  readonly attempt = signal<Attempt | undefined>(undefined);

  /** The king that just stood up is the very first one. */
  readonly isNewcomer = signal(false);
  /** After a rescue, the visitor wants to know what went wrong in the game. */
  readonly isReviewing = linkedSignal({ source: this.attempt, computation: () => false });

  readonly screen = computed<Screen>(() => {
    const { page } = this.address.place();
    if (page === 'join' || page === 'match' || page === 'about') return page;
    if (page === 'game') return 'lesson';
    const attempt = this.attempt();
    if (attempt?.isWon() && attempt.task.kind !== 'recall') return 'finale';
    if (page !== 'home') return 'rescue';
    return attempt?.task.kind === 'first' ? 'first' : 'home';
  });

  /** Why there is no king on the board. A sentence for the visitor */
  readonly problem = computed(() => {
    const isUnknown = this.address.place().page === 'king' && !this.king();
    if (isUnknown)
      return 'This king is not here. Your kings only live in the browser that knows them.';
    return this.failure() ?? this.guests.problem();
  });

  constructor() {
    effect(() => {
      const task = this.task();
      untracked(() => this.open(task));
    });
    effect(() => {
      const king = this.king();
      if (king?.look === 'waiting') untracked(() => this.prepare(king));
    });
    effect(() => {
      const attempt = this.attempt();
      if (attempt?.isFound()) untracked(() => this.remember(attempt));
      else if (attempt?.isWon()) untracked(() => this.keep(attempt));
    });
    this.lookForNewGames();
  }

  choose(id: string): void {
    this.isTouched.set(true);
    this.chosen.set(id);
  }

  /** Somebody touches the board: it stops moving by itself. */
  touch(): void {
    const attempt = this.attempt();
    // The first king needs no engine, but the next one does. So it wakes up while the visitor enjoys this one.
    if (attempt?.task.kind === 'first' && !this.isTouched())
      this.engine.look(attempt.fen, { depth: 1, time: 10 }).catch(() => undefined);
    this.isTouched.set(true);
    attempt?.cut();
  }

  /** A move on the board. On the page with the shelf, it opens the rescue. */
  play(uci: string): void {
    const attempt = this.attempt();
    if (!attempt) return this.early.set(uci);
    this.start();
    this.held.set(attempt.task);
    void attempt.play(uci).then(() => {
      if (attempt.state().good > 0 && attempt.task.kind === 'own') this.askCoach(attempt.task);
    });
  }

  /** From the shelf to the rescue. The king on the board stays the same. */
  start(): void {
    const task = this.task();
    if (this.address.place().page !== 'home') return;
    if (task?.kind === 'own') this.address.go({ page: 'king', id: task.game.id });
    if (task?.kind === 'day' || task?.kind === 'famous') this.address.go(this.placeOf(task));
  }

  /** The same king once more, if the way has led nowhere */
  restart(): void {
    this.open(this.task());
  }

  /** Why it went wrong, in the words of the coach if there are any */
  review(): void {
    const task = this.task();
    if (task) this.askCoach(task);
    this.isReviewing.set(true);
  }

  /** To the shelf, also from the end of a rescue that began there */
  goHome(): void {
    this.release();
    this.address.go({ page: 'home' });
  }

  /** The shelf again after new games came to it, or the one game that somebody has brought */
  goOn(id?: string): void {
    this.release();
    this.address.goOn(id ? { page: 'king', id } : { page: 'home' });
  }

  next(): void {
    const place = this.placeOfNext(this.following());
    this.release();
    this.address.goOn(place);
  }

  private placeOfNext(offer: Offer): Place {
    if (offer.kind === 'match') return { page: 'match' };
    if (offer.kind !== 'king') return this.placeOf(offer.task);
    const isRecall = offer.king.standing === 'wobbling';
    return isRecall ? { page: 'home' } : { page: 'king', id: offer.king.game.id };
  }

  private placeOf = ({ kind, ours }: Task): Place =>
    kind === 'famous'
      ? { page: 'famous', id: ours!.id }
      : { page: 'day', day: this.guests.today() };

  /** Nothing stays on the board just because it was there. */
  private release(): void {
    this.held.set(undefined);
    this.chosen.set(undefined);
    this.isTouched.set(false);
  }

  /** Now, and whenever somebody comes back to the page. The shelf knows how often the chess sites may be asked. */
  private lookForNewGames(): void {
    const look = () => {
      if (document.visibilityState !== 'visible') return;
      // On a phone, the same page can stay open for weeks.
      this.guests.today.set(dayOf(Date.now()));
      void this.kings.refresh();
    };
    document.addEventListener('visibilitychange', look);
    inject(DestroyRef).onDestroy(() => document.removeEventListener('visibilitychange', look));
    look();
  }

  private prepare({ game }: ShelfKing): void {
    this.failure.set(undefined);
    this.kings.prepare(game.id).catch((error: Error) => {
      if (error.name !== 'AbortError') this.failure.set(error.message);
    });
  }

  /** It needs some seconds to write, so it begins with the first good move. It writes only once about a game. */
  private askCoach({ game, point }: Task): void {
    if (point.facts && !this.coach.isAbout(game)) void this.coach.teach(game, [point.ply]);
  }

  private open(task?: Task): void {
    this.attempt()?.close();
    const attempt = task && new Attempt(task, this.engine);
    this.attempt.set(attempt);
    attempt?.arrive();
    const early = this.early();
    if (attempt && early) this.play(early);
  }

  /** A king that was won back goes to the shelf, also if it was not the visitor's own. */
  private keep({ task, state }: Attempt): void {
    const { kind } = state().ending!;
    this.isNewcomer.set(this.kings.shelf().length === 0);
    if (task.kind === 'own') return this.kings.wonBack(task.game.id, kind);
    this.kings.addOurs(task.ours ?? { ...task, id: task.game.id }, kind);
  }

  /** A wobbling king has seen its move. It stands, and after a moment the next one follows by itself. */
  private remember(attempt: Attempt): void {
    const { game } = attempt.task;
    attempt.close();
    this.kings.recall(game.id, attempt.isClean());
    setTimeout(() => {
      if (attempt === this.attempt()) this.release();
    }, PAUSE);
  }

  private findTask(): Task | undefined {
    const place = this.address.place();
    if (place.page === 'friend') return this.guests.fromAFriend();
    if (place.page === 'day') return this.guests.ofTheDay();
    if (place.page === 'famous')
      return this.guests.famous().find(({ ours }) => ours?.id === place.id);
    const isHome = place.page === 'home';
    // Whoever has just told us their name does not want to see the very first king again.
    const isLoading = this.kings.search().state === 'loading';
    if (isHome && this.kings.shelf().length === 0)
      return isLoading ? undefined : taskOfOurs('first', firstKing());
    const [king, offer] = [this.king(), this.offer()];
    if (king) return taskOfKing(king);
    return isHome && 'task' in offer ? offer.task : undefined;
  }

  private untilThePlaceChanges<T>() {
    return linkedSignal<Place, T | undefined>({
      source: this.address.place,
      computation: () => undefined,
    });
  }
}
