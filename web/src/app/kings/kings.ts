import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { SharedEngine } from '../engine/shared-engine';
import { loadLinked, readEntry, readPasted, type Entry } from '../games/entry';
import type { PlayedGame, Site } from '../games/game';
import { findPlayers, loadGames, type Player } from '../games/players';
import { GamesProblem } from '../games/problem';
import type { TurningPoint } from '../rescue/turning-point';
import { addKing, fallenKing, isLost, isSameGame, pickGame, settle, takeIn } from './arrivals';
import { findHabits } from './habits';
import type { King, ShelfKing } from './king';
import { NOTHING, type KeptKing, type KnownPlayer } from './memory';
import { Notebook } from './notebook';
import type { OurKing } from './ours';
import { pack } from './pack';
import { Preparer } from './preparer';
import { arrange, pickNext, pointOf } from './shelf';
import { recall, winBack } from './wobbling';

/** What happens at the chess sites because the visitor asked for it */
export type Search =
  | { state: 'idle' }
  /** Looking for a name or for a single game */
  | { state: 'asking' }
  /** The games of this player arrive. The first king is on the shelf before all of them are here. */
  | { state: 'loading'; player: Player }
  | { state: 'problem'; problem: GamesProblem };

export type Entered =
  /** Both sites know the name. The page asks, and calls `add` for every player who is the visitor. */
  | { kind: 'choose'; players: Player[] }
  /** kings: how many lost games came to the shelf. id: the king of a single game, which the visitor wants to see now */
  | { kind: 'added'; kings: number; id?: string }
  | { kind: 'problem'; problem: GamesProblem }
  /** The visitor has entered something else in the meantime, or wants to be forgotten. There is nothing to say. */
  | { kind: 'stopped' };

type Ending = NonNullable<King['ending']>;

const MINUTE = 60_000;
/** Until a site is asked for new games again */
const PAUSE = 10 * MINUTE;
/** A question for new games misses some, like a long game that began days ago. So now and then the question is for all. */
const WEEK = 7 * 24 * 60 * MINUTE;
/** More than a site sends at once */
const MOST_SEEN = 100;

/** The shelf with the lost games of the visitor. It lives in this browser and nowhere else. */
@Injectable({ providedIn: 'root' })
export class Kings {
  private readonly notebook = new Notebook();
  private readonly preparer = new Preparer(
    inject(SharedEngine),
    (unreadable) => pickGame(this.notebook.look(), unreadable),
    (game, point) => this.notebook.change((memory) => settle(memory, game, point)),
  );
  private readonly now = signal(Date.now());
  private readonly isAsking = signal(false);
  private readonly loading = signal<Player[]>([]);
  private readonly problem = signal<GamesProblem | undefined>(undefined);
  private readonly kings = computed(() => this.notebook.memory().kings);
  /** The kings that were here when the page was opened. All others have arrived since. */
  private readonly early = signal(new Set(this.kings().map(({ game }) => game.id)));

  readonly players = computed<Player[]>(() => this.notebook.memory().players);
  /** The newest game first */
  readonly shelf = computed(() => arrange(this.kings(), this.early(), this.now()));
  /** The one thing to do now: a wobbling king, then the newest one that was winning, then the newest open one */
  readonly next = computed<ShelfKing | undefined>(() => pickNext(this.shelf()));
  /** What knocks the kings over most. Empty until four games show it. */
  readonly habits = computed(() => findHabits(this.kings()));
  readonly search = computed<Search>(() => {
    const [player] = this.loading();
    const problem = this.problem();
    if (player) return { state: 'loading', player };
    if (this.isAsking()) return { state: 'asking' };
    return problem ? { state: 'problem', problem } : { state: 'idle' };
  });

  /** Ends when the visitor wants to be forgotten. What began before must not write anything after that. */
  private visit = new AbortController();
  private question = new AbortController();
  private loads = new Map<string, Promise<number>>();

  constructor() {
    const follow = () => this.followOtherTab();
    window.addEventListener('storage', follow);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('storage', follow));
  }

  // ------------------------------------------------------------------ games arrive

  /** Whatever the visitor typed into the one field: a name, a link to a profile or to a game, or a whole game */
  async enter(text: string, site?: Site): Promise<Entered> {
    this.question.abort();
    const question = (this.question = new AbortController());
    const signal = AbortSignal.any([question.signal, this.visit.signal]);
    this.problem.set(undefined);
    this.isAsking.set(true);
    try {
      const found = await this.find(readEntry(text), site, signal);
      if (!Array.isArray(found)) return { kind: 'added', kings: 1, id: this.addGame(found) };
      if (found.length > 1) return { kind: 'choose', players: found };
      return await this.addPlayer(found[0], signal);
    } catch (error) {
      return this.explain(error, signal);
    } finally {
      if (question === this.question) this.isAsking.set(false);
    }
  }

  private async find(
    entry: Entry,
    site: Site | undefined,
    signal: AbortSignal,
  ): Promise<Player[] | PlayedGame> {
    if (entry.kind === 'nothing') {
      throw new GamesProblem('unreadable', 'Type your name, or paste a link or a whole game.');
    }
    if (entry.kind === 'game') return readPasted(entry.text, { name: this.nameIn(entry.text) });
    if (entry.kind === 'link') {
      const me = this.players().find((player) => player.site === entry.site);
      return loadLinked(entry, { name: me?.name, signal });
    }
    const asked = entry.site ?? site;
    const players = await findPlayers(entry.name, { site: asked, signal });
    if (players.length > 0) return players;
    throw new GamesProblem('not-found', `Nobody is called ${entry.name}`, asked);
  }

  /** The name of the visitor, if a pasted game has it */
  private nameIn(game: string): string | undefined {
    const text = game.toLowerCase();
    return this.players().find(({ name }) => text.includes(`"${name.toLowerCase()}"`))?.name;
  }

  /** Remembers the player, and the lost games come to the shelf. If that fails, `search` says why. */
  async add(player: Player): Promise<void> {
    await this.addPlayer(player, this.visit.signal);
  }

  private async addPlayer(player: Player, signal: AbortSignal): Promise<Entered> {
    this.problem.set(undefined);
    this.loading.update((players) => [...players, player]);
    try {
      this.remember(player);
      return { kind: 'added', kings: await this.load(player) };
    } catch (error) {
      return this.explain(error, signal);
    } finally {
      this.loading.update((players) => players.filter((other) => other !== player));
    }
  }

  private explain(error: unknown, signal: AbortSignal): Entered {
    if (signal.aborted) return { kind: 'stopped' };
    if (!(error instanceof GamesProblem)) throw error;
    this.problem.set(error);
    return { kind: 'problem', problem: error };
  }

  /** A single game that was pasted, linked or played here. The engine looks at it first. Returns the id of its king. */
  addGame(game: PlayedGame): string {
    const known = this.notebook.look().kings.find((king) => isSameGame(king.game, game));
    if (!known) this.notebook.change((memory) => addKing(memory, fallenKing(game, Date.now())));
    const { id } = known?.game ?? game;
    // If the engine does not work, whoever asks for this king hears about it.
    this.prepare(id).catch(() => undefined);
    return id;
  }

  /**
   * A king that the visitor has just won back, although the game was not theirs: the one on the first page, the king of
   * the day, or one from a friend. It stands on the shelf from now on.
   */
  addOurs({ game, point }: OurKing, ending: Ending): void {
    if (!this.kept(game.id)) {
      const king = { ...fallenKing(game, Date.now()), point: pack(point) };
      this.notebook.change((memory) => addKing(memory, { ...king, look: 'ready', isGuest: true }));
    }
    this.wonBack(game.id, ending);
  }

  /** New lost games since the last visit. Quiet, and it never disturbs a rescue. */
  async refresh(): Promise<void> {
    this.now.set(Date.now());
    void this.preparer.prepareAll();
    const { players } = this.notebook.look();
    const due = players.filter(({ askedAt }) => isOver(PAUSE, askedAt));
    await Promise.allSettled(due.map((player) => this.load(player)));
  }

  /** Whoever asks for a player whose games are already on their way waits for the same answer. */
  private load(player: Player): Promise<number> {
    const { loads } = this;
    const key = keyOf(player);
    const load = loads.get(key) ?? this.loadNew(player).finally(() => loads.delete(key));
    loads.set(key, load);
    return load;
  }

  /** Returns how many lost games came. */
  private async loadNew(player: Player): Promise<number> {
    const { signal } = this.visit;
    const { seen = [], newest = 0, askedForAllAt } = this.known(player) ?? {};
    const isForAll = isOver(WEEK, askedForAllAt);
    const isNew = ({ id }: PlayedGame) => !seen.includes(id);

    let hasLost = false;
    // The newest lost game does not wait for the others, so the visitor can play it after two seconds.
    const onGame = (game: PlayedGame) => {
      if (hasLost || !isLost(game) || !isNew(game)) return;
      hasLost = true;
      this.take([game]);
    };
    const games = await loadGames(player, { since: isForAll ? 0 : newest, onGame, signal });
    signal.throwIfAborted();

    const fresh = games.filter(isNew);
    this.take(fresh);
    this.remember(player, {
      seen: [...fresh.map(({ id }) => id), ...seen].slice(0, MOST_SEEN),
      newest: Math.max(newest, games[0]?.playedAt ?? 0),
      askedAt: Date.now(),
      askedForAllAt: isForAll ? Date.now() : askedForAllAt,
    });
    return fresh.filter(isLost).length;
  }

  private take(games: PlayedGame[]): void {
    this.notebook.change((memory) => takeIn(memory, games));
    void this.preparer.prepareAll();
  }

  // ------------------------------------------------------------------ the engine looks at them

  /**
   * The turning point of this king, now, before all others. Undefined if there is nothing to win back, and then the king
   * is gone. Throws an EngineError with a sentence for the visitor, or an AbortError if another king became more important.
   */
  async prepare(id: string): Promise<TurningPoint | undefined> {
    const king = this.kept(id);
    if (king?.look === 'waiting') return this.preparer.prepare(king.game);
    return king?.point && pointOf(king.point);
  }

  // ------------------------------------------------------------------ the visitor plays

  wonBack(id: string, ending: Ending): void {
    this.changeKing(id, (king, now) => winBack(king, ending, now));
  }

  /** The key move of a wobbling king: found or not */
  recall(id: string, isRight: boolean): void {
    this.changeKing(id, (king, now) => recall(king, isRight, now));
  }

  private changeKing(id: string, update: (king: KeptKing, now: number) => KeptKing): void {
    const now = Date.now();
    this.now.set(now);
    this.notebook.change((memory) => ({
      ...memory,
      kings: memory.kings.map((king) => (king.game.id === id ? update(king, now) : king)),
    }));
  }

  // ------------------------------------------------------------------ the memory

  /** Deletes everything that this browser knows about the visitor */
  forget(): void {
    this.notebook.forget();
    this.stop();
  }

  private followOtherTab(): void {
    const before = this.notebook.memory();
    const now = this.notebook.look();
    if (now === NOTHING && before !== NOTHING) this.stop();
  }

  private stop(): void {
    this.visit.abort();
    this.visit = new AbortController();
    this.loads = new Map();
    this.preparer.stop();
    this.early.set(new Set());
    this.problem.set(undefined);
  }

  private remember(player: Player, changes: Partial<KnownPlayer> = {}): void {
    const known = this.known(player);
    const current = { ...known, ...player, ...changes };
    this.notebook.change((memory) => ({
      ...memory,
      players: known
        ? memory.players.map((other) => (other === known ? current : other))
        : [...memory.players, current],
    }));
  }

  private known = (player: Player): KnownPlayer | undefined =>
    this.notebook.look().players.find((other) => keyOf(other) === keyOf(player));

  private kept = (id: string): KeptKing | undefined =>
    this.notebook.look().kings.find(({ game }) => game.id === id);
}

const keyOf = ({ site, name }: Player): string => `${site} ${name.toLowerCase()}`;
/** Also true if the clock of the device was wrong once, and `since` is in the future. */
const isOver = (pause: number, since = 0): boolean => Math.abs(Date.now() - since) >= pause;
