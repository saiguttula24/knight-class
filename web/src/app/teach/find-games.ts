import { inject, Injectable, InjectionToken } from '@angular/core';
import { readEntry } from '../games/entry';
import type { PlayedGame, Speed } from '../games/game';
import { findPlayers, loadGames, type Player } from '../games/players';
import { GamesProblem } from '../games/problem';
import { sayProblem } from '../join/words';

/** A clear chance comes about once in a game or less, so a habit needs many games. Each takes about half a second. */
export const GAMES = 30;
/** Among so many games there are nearly always enough slow ones. */
const LOOK_AT = 60;
/** People think longer in these games, so what they overlook there is a habit and not the clock. */
const SLOW: Speed[] = ['classical', 'rapid', 'blitz', 'daily'];

export type Found =
  | { kind: 'games'; games: PlayedGame[] }
  /** Two players have this name, one on each site. */
  | { kind: 'choose'; players: Player[] }
  /** A sentence that says what to do next */
  | { kind: 'problem'; text: string };

export const SITES = new InjectionToken('Lichess and Chess.com', {
  providedIn: 'root',
  factory: () => ({ findPlayers, loadGames }),
});

/** Brings the last games of somebody who types a name. */
@Injectable({ providedIn: 'root' })
export class FindGames {
  private readonly sites = inject(SITES);

  async of(typed: string, signal: AbortSignal): Promise<Found> {
    const entry = readEntry(typed);
    if (entry.kind === 'nothing') return problem('Type the name that you play with, please.');
    if (entry.kind !== 'name')
      return problem('That is a single game. I need your name, because I read several of them.');
    return this.orProblem(typed, async () => {
      const players = await this.sites.findPlayers(entry.name, { site: entry.site, signal });
      if (players.length === 0)
        throw new GamesProblem('not-found', `nobody is called ${entry.name}`, entry.site);
      return players.length > 1 ? { kind: 'choose', players } : this.load(players[0], signal);
    });
  }

  by = (player: Player, signal: AbortSignal): Promise<Found> =>
    this.orProblem(player.name, () => this.load(player, signal));

  private async load(player: Player, signal: AbortSignal): Promise<Found> {
    const games = chooseGames(await this.sites.loadGames(player, { limit: LOOK_AT, signal }));
    return games.length > 0
      ? { kind: 'games', games }
      : problem(
          'There is no finished game with this name lately. Take our practice player instead.',
        );
  }

  private async orProblem(typed: string, find: () => Promise<Found>): Promise<Found> {
    try {
      return await find();
    } catch (error) {
      if (error instanceof GamesProblem) return problem(sayProblem(error, typed));
      throw error;
    }
  }
}

const problem = (text: string): Found => ({ kind: 'problem', text });

/** The newest games, and fast ones only if there are not enough others. Expects the newest first. */
export function chooseGames(games: PlayedGame[]): PlayedGame[] {
  const isSlow = ({ speed }: PlayedGame) => !!speed && SLOW.includes(speed);
  const others = games.filter((game) => !isSlow(game));
  return [...games.filter(isSlow), ...others].slice(0, GAMES);
}
