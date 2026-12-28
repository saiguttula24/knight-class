import { TestBed } from '@angular/core/testing';
import type { PlayedGame } from '../games/game';
import type { Player } from '../games/players';
import { GamesProblem } from '../games/problem';
import { chooseGames, FindGames, GAMES, SITES } from './find-games';
import { playedGame } from './samples';

const LICHESS: Player = { site: 'lichess', name: 'Mira_Lund', rating: 1391 };
const CHESS_COM: Player = { site: 'chess.com', name: 'mira_lund', rating: 1204 };

describe('finding the games of a pupil', () => {
  let players: Player[];
  let games: PlayedGame[];
  let problem: GamesProblem | undefined;
  let asked: Player[];

  const find = (typed: string) => TestBed.inject(FindGames).of(typed, new AbortController().signal);

  beforeEach(() => {
    [players, games, problem, asked] = [[LICHESS], [playedGame()], undefined, []];
    const sites = {
      findPlayers: async () => {
        if (problem) throw problem;
        return players;
      },
      loadGames: async (player: Player) => {
        asked.push(player);
        return games;
      },
    };
    TestBed.configureTestingModule({ providers: [{ provide: SITES, useValue: sites }] });
  });

  it('loads them if one player has this name', async () => {
    expect(await find('mira_lund')).toEqual({ kind: 'games', games });
  });

  it('asks which one it is if the name exists on both sites', async () => {
    players = [LICHESS, CHESS_COM];
    expect(await find('mira_lund')).toEqual({ kind: 'choose', players });
    expect(asked).toEqual([]);
  });

  it('says what to do if nobody has this name', async () => {
    players = [];
    expect(await find('mira_lunt')).toEqual({
      kind: 'problem',
      text: 'Nobody on Chess.com or Lichess is called “mira_lunt”. Check the spelling.',
    });
  });

  it('says what to do without a connection', async () => {
    problem = new GamesProblem('offline', 'failed', 'lichess');
    expect(await find('mira_lund')).toMatchObject({
      text: 'No answer from Lichess. Check your connection and try again.',
    });
  });

  it('wants a name and not a single game', async () => {
    expect(await find('https://lichess.org/aB3dE6gH')).toMatchObject({ kind: 'problem' });
    expect(await find('')).toMatchObject({ kind: 'problem' });
    expect(asked).toEqual([]);
  });

  it('offers the practice player to somebody without a game', async () => {
    games = [];
    expect(await find('mira_lund')).toMatchObject({
      kind: 'problem',
      text: expect.stringContaining('practice player'),
    });
  });
});

describe('choosing the games', () => {
  const games = (count: number, speed: PlayedGame['speed']) =>
    Array.from({ length: count }, (_, at) => playedGame({ id: `${speed}-${at}`, speed }));

  it('takes the newest slow games before the fast ones', () => {
    const chosen = chooseGames([...games(20, 'bullet'), ...games(40, 'blitz')]);
    expect(chosen).toHaveLength(GAMES);
    expect(chosen.every(({ speed }) => speed === 'blitz')).toBe(true);
    expect(chosen[0].id).toBe('blitz-0');
  });

  it('fills up with fast games if there are not enough others', () => {
    const chosen = chooseGames([...games(40, 'bullet'), ...games(5, 'rapid')]);
    expect(chosen.filter(({ speed }) => speed === 'rapid')).toHaveLength(5);
    expect(chosen).toHaveLength(GAMES);
  });
});
