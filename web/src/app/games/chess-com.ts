import type { PlayedGame, Speed } from './game';
import { toUci } from './moves';
import type { Player } from './players';
import { mainRating } from './rating';
import { seenBy, sideNamed } from './side';
import { SiteClient } from './site-client';
import { cleanName, fields, list, number, ratingOf, text, type Fields } from './untrusted';

const DAY = 86_400_000;
/** Somebody who plays twice a month should not have to wait for a dozen answers. */
const MOST_MONTHS = 6;

const SPEEDS: Speed[] = ['bullet', 'blitz', 'rapid', 'classical', 'daily'];
/** What the result of the loser says about the end */
const ENDINGS = new Map<string, PlayedGame['ending']>([
  ['checkmated', 'mate'],
  ['resigned', 'resigned'],
  ['timeout', 'time'],
  ['abandoned', 'left'],
]);
const DRAWS = ['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient'];

const client = new SiteClient('chess.com', 'https://api.chess.com/pub/player/');

/** A name with capital letters would lead to a redirect, which costs a request. */
const pathOf = (name: string): string => encodeURIComponent(name.toLowerCase());

export async function findPlayer(name: string, signal?: AbortSignal): Promise<Player> {
  const profile = fields(await client.json(pathOf(name), { signal }));
  // Only the address of the profile keeps the capital letters of a name.
  const spelled = /\/member\/([\w-]+)$/.exec(text(profile['url']))?.[1];
  const lastOnline = number(profile['last_online']);
  return { site: 'chess.com', name: spelled ?? name, lastSeen: lastOnline && lastOnline * 1000 };
}

export async function findRating(name: string, signal?: AbortSignal): Promise<number | undefined> {
  const stats = fields(await client.json(`${pathOf(name)}/stats`, { signal }));
  const speeds = SPEEDS.map((speed) => fields(stats[`chess_${speed}`]));
  return mainRating(
    speeds.map(({ last, record }) => {
      const { win, loss, draw } = fields(record);
      const games = [win, loss, draw].reduce<number>((sum, one) => sum + (number(one) ?? 0), 0);
      return { games, rating: ratingOf(fields(last)['rating']) };
    }),
  );
}

export async function* loadGames(
  name: string,
  { since, limit, signal }: { since: number; limit: number; signal?: AbortSignal },
): AsyncGenerator<PlayedGame> {
  // Nobody says in which time zone a month begins there.
  const firstMonth = monthOf(since - DAY);
  let left = limit;
  for await (const month of monthsOf(name, signal)) {
    if (month < firstMonth) return;
    const { games } = fields(await client.json(`${pathOf(name)}/games/${month}`, { signal }));
    const isNew = (record: Fields) => endOf(record) > since;
    const records = list(games).map(fields).filter(isNew).slice(-left).reverse();
    for (const record of records) {
      const game = readRecord(record, name);
      if (game) yield game;
    }
    left -= records.length;
    if (left === 0 || month === firstMonth) return;
  }
}

/**
 * Newest first, as '2026/12'. The list of all months is a request of its own, and most people have played
 * this month or the month before, so these two do not wait for it.
 */
async function* monthsOf(name: string, signal?: AbortSignal): AsyncGenerator<string> {
  const now = new Date();
  const recent = [0, 1].map((ago) =>
    monthOf(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - ago)),
  );
  yield* recent;
  const { archives } = fields(await client.json(`${pathOf(name)}/games/archives`, { signal }));
  const months = list(archives).map((address) => /\d{4}\/\d\d$/.exec(text(address))?.[0] ?? '');
  const older = months.filter((month) => month && !recent.includes(month)).reverse();
  yield* older.slice(0, MOST_MONTHS - recent.length);
}

const monthOf = (time: number): string =>
  new Date(time).toISOString().slice(0, 7).replace('-', '/');
const endOf = (record: Fields): number => (number(record['end_time']) ?? 0) * 1000;

/** Undefined for everything that is no finished game of normal chess of this player. */
function readRecord(record: Fields, name: string): PlayedGame | undefined {
  const [, kind, id] = /\/game\/(live|daily)\/(\d+)$/.exec(text(record['url'])) ?? [];
  const pgn = text(record['pgn']);
  const moves = toUci(movesIn(pgn));
  if (record['rules'] !== 'chess' || pgn.includes('[FEN "') || !id || !moves) return undefined;

  const [white, black] = [fields(record['white']), fields(record['black'])];
  const players = { white: playerIn(white), black: playerIn(black) };
  const side = sideNamed(name, players);
  const winner =
    white['result'] === 'win' ? 'white' : black['result'] === 'win' ? 'black' : undefined;
  if (!side || (!winner && !DRAWS.includes(text(white['result'])))) return undefined;

  const loser = winner === 'white' ? black : white;
  const ending = ENDINGS.get(text(loser['result'])) ?? 'unknown';
  return {
    ...seenBy(side, { players, winner, ending, moves }),
    id: `chess.com:${id}`,
    from: 'chess.com',
    url: `https://www.chess.com/game/${kind}/${id}`,
    speed: SPEEDS.find((speed) => speed === record['time_class']),
    playedAt: endOf(record),
  };
}

const playerIn = (player: Fields): { name: string; rating?: number } => ({
  name: cleanName(text(player['username'])),
  rating: ratingOf(player['rating']),
});

/** From 'headers, an empty line, 1. e4 {[%clk 0:02:59]} 1... c5 {[%clk 0:02:58]} 0-1' */
function movesIn(pgn: string): string[] {
  const moves = pgn.trim().split('\n\n').at(-1) ?? '';
  return moves.replace(/\{[^{}]*\}/g, ' ').match(/[KQRBNOa-h][\w=+#-]+/g) ?? [];
}
