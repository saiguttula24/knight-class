import type { Color, Score } from '../../../../api/src/contract';
import type { PlayedGame, Speed } from './game';
import { toUci } from './moves';
import type { Player } from './players';
import { GamesProblem } from './problem';
import { mainRating } from './rating';
import { seenBy, sideNamed, sideOf, type FinishedGame, type Whose } from './side';
import { SiteClient } from './site-client';
import { cleanName, fields, list, number, ratingOf, text, type Fields } from './untrusted';

const DAY = 86_400_000;
const ONE_PER_LINE = { Accept: 'application/x-ndjson' };

const SPEEDS = new Map<string, Speed>([
  ['ultraBullet', 'bullet'],
  ['bullet', 'bullet'],
  ['blitz', 'blitz'],
  ['rapid', 'rapid'],
  ['classical', 'classical'],
  ['correspondence', 'daily'],
]);
/** A game with another status was never finished. */
const ENDINGS = new Map<string, PlayedGame['ending']>([
  ['mate', 'mate'],
  ['resign', 'resigned'],
  ['outoftime', 'time'],
  ['timeout', 'left'],
  ['draw', 'draw'],
  ['stalemate', 'draw'],
  ['insufficientMaterialClaim', 'draw'],
  ['cheat', 'unknown'],
  ['unknownFinish', 'unknown'],
]);

const client = new SiteClient('lichess', 'https://lichess.org');

export async function findPlayer(name: string, signal?: AbortSignal): Promise<Player> {
  const user = fields(await client.json(`/api/user/${encodeURIComponent(name)}`, { signal }));
  if (user['disabled']) throw new GamesProblem('not-found', `${name} is closed`, 'lichess');
  const speeds = [...SPEEDS.keys()].map((speed) => fields(fields(user['perfs'])[speed]));
  const ratings = speeds.map(({ games, rating }) => ({
    games: number(games),
    rating: ratingOf(rating),
  }));
  return {
    site: 'lichess',
    name: cleanName(text(user['username'])) || name,
    // Everybody starts with a rating of 1500 there, also without a single game.
    rating: number(fields(user['count'])['all']) ? mainRating(ratings) : undefined,
    lastSeen: number(user['seenAt']),
  };
}

export async function* loadGames(
  name: string,
  { since, limit, signal }: { since: number; limit: number; signal?: AbortSignal },
): AsyncGenerator<PlayedGame> {
  // Other variants are sorted out here, because the site sends more than `max` games if it gets `perfType` as well.
  const query = new URLSearchParams({ max: String(limit), evals: 'true' });
  // The site compares `since` with the start of a game, and a long one can have started the day before.
  if (since) query.set('since', String(since - DAY));
  const path = `/api/games/user/${encodeURIComponent(name)}?${query}`;
  for await (const line of client.lines(path, { headers: ONE_PER_LINE, signal })) {
    const game = readRecord(fields(line), ({ players }) => sideNamed(name, players));
    if (game && game.playedAt > since) yield game;
  }
}

export async function loadGame(
  id: string,
  whose: Whose,
  signal?: AbortSignal,
): Promise<PlayedGame> {
  // `/game/export` answers without CORS headers if there is no such game, and to a browser that looks like a lost connection.
  const answer = client.lines('/api/games/export/_ids?evals=true', {
    method: 'POST',
    body: id,
    headers: ONE_PER_LINE,
    // For some games the site has sent people without an account to its login page, which looks the same.
    redirect: 'manual',
    signal,
  });
  let record: Fields | undefined;
  for await (const line of answer) record = fields(line);
  if (!record) throw new GamesProblem('not-found', `lichess has no game ${id}`, 'lichess');
  const game = readRecord(record, ({ players, winner }) => sideOf(whose, players, winner));
  if (!game) throw new GamesProblem('not-supported', `${id} is no normal game`, 'lichess');
  return game;
}

/** Undefined for everything that is no finished game of normal chess, and if it belongs to nobody. */
function readRecord(
  record: Fields,
  findSide: (game: FinishedGame) => Color | undefined,
): (PlayedGame & { playedAt: number }) | undefined {
  const id = text(record['id']);
  const ending = ENDINGS.get(text(record['status']));
  const moves = toUci(text(record['moves']).split(' '));
  const playedAt = number(record['lastMoveAt']);
  if (record['variant'] !== 'standard' || !/^\w{8}$/.test(id)) return undefined;
  if (!ending || !moves || !playedAt) return undefined;

  const { white, black } = fields(record['players']);
  const winner = (['white', 'black'] as const).find((color) => color === record['winner']);
  const game = {
    players: { white: playerIn(white), black: playerIn(black) },
    winner,
    ending,
    moves,
  };
  const side = findSide(game);
  if (!side) return undefined;
  return {
    ...seenBy(side, game),
    id: `lichess:${id}`,
    from: 'lichess',
    url: `https://lichess.org/${id}${side === 'black' ? '/black' : ''}`,
    speed: SPEEDS.get(text(record['speed'])),
    playedAt,
    scores: scoresIn(record, game),
  };
}

/** Somebody with an account, the computer, a name from an imported game, or a stranger without a name */
function playerIn(value: unknown): { name: string; rating?: number } {
  const player = fields(value);
  const level = number(player['aiLevel']);
  const name = text(fields(player['user'])['name']) || text(player['name']);
  return {
    name: cleanName(level ? `Stockfish level ${level}` : name),
    rating: ratingOf(player['rating']),
  };
}

/** A finished mate is a mate in one for the winner here. The site calls it 'mate 0' or leaves it out. */
function scoresIn(record: Fields, { ending, winner, moves }: FinishedGame): Score[] | undefined {
  const scores = list(record['analysis']).map(scoreIn);
  if (ending === 'mate') scores.splice(moves.length - 1, 1, { mate: winner === 'white' ? 1 : -1 });
  const isComplete = scores.length === moves.length && scores.every((score) => score !== undefined);
  return isComplete ? scores : undefined;
}

function scoreIn(entry: unknown): Score | undefined {
  const { eval: cp, mate } = fields(entry);
  if (number(cp) !== undefined) return { cp: number(cp)! };
  return number(mate) ? { mate: number(mate)! } : undefined;
}
