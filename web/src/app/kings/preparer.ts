import { EngineError } from '../engine/engine';
import type { SharedEngine } from '../engine/shared-engine';
import type { PlayedGame } from '../games/game';
import { findTurningPoint, WINNING, type TurningPoint } from '../rescue/turning-point';

/** A game that the engine is looking at */
interface Work {
  id: string;
  stop: AbortController;
  point: Promise<TurningPoint | undefined>;
}

/** Lets the engine look at one game after the other, as long as `next` has one. */
export class Preparer {
  private work?: Work;
  private isBusy = false;
  /** Games that nobody could read on this visit. They must not keep the others waiting. */
  private readonly unreadable = new Set<string>();

  constructor(
    private readonly engine: SharedEngine,
    private readonly next: (unreadable: ReadonlySet<string>) => PlayedGame | undefined,
    /** Without a point there is nothing to win back in this game. */
    private readonly finish: (game: PlayedGame, point?: TurningPoint) => void,
  ) {}

  /** This game now, before all others */
  prepare(game: PlayedGame): Promise<TurningPoint | undefined> {
    if (this.work?.id !== game.id) {
      this.stop();
      this.work = this.start(game);
    }
    const { point } = this.work;
    void this.prepareAll();
    return point;
  }

  async prepareAll(): Promise<void> {
    if (this.isBusy) return;
    this.isBusy = true;
    let game: PlayedGame | undefined;
    while ((game = this.next(this.unreadable))) {
      const work = (this.work ??= this.start(game));
      const failure = await work.point.then(
        () => undefined,
        (error: unknown) => error,
      );
      if (this.work === work) this.work = undefined;
      if (!failure || work.stop.signal.aborted) continue;
      // Without an engine they all wait for the next visit.
      if (failure instanceof EngineError) break;
      console.error(`The game ${work.id} could not be prepared:`, failure);
      this.unreadable.add(work.id);
    }
    this.isBusy = false;
  }

  stop(): void {
    this.work?.stop.abort();
    this.work = undefined;
  }

  private start(game: PlayedGame): Work {
    const stop = new AbortController();
    return { id: game.id, stop, point: this.find(game, stop.signal) };
  }

  private async find(game: PlayedGame, signal: AbortSignal): Promise<TurningPoint | undefined> {
    const found = await this.engine.inBackground(
      (look, stop) => findTurningPoint(game, look, { signal: stop }),
      signal,
    );
    signal.throwIfAborted();
    // If the game was not lost, only a win that was thrown away is worth coming back for.
    const isWorthIt = game.result === 'lost' || (found && found.chanceBefore >= WINNING);
    const point = isWorthIt ? found : undefined;
    this.finish(game, point);
    return point;
  }
}
