import * as chessCom from './chess-com';
import type { PlayedGame, Site } from './game';
import * as lichess from './lichess';
import { GamesProblem } from './problem';
import { isName } from './untrusted';

const SITES = { lichess, 'chess.com': chessCom };

export interface Player {
  site: Site;
  /** Spelled as on the site */
  name: string;
  /** At the speed they play most. Missing without games, and at Chess.com if nobody has to choose between two players. */
  rating?: number;
  /** Milliseconds since 1970 */
  lastSeen?: number;
}

/**
 * Asks both sites at the same time. Empty if nobody has this name. If one site does not answer and the other one
 * knows the name, that is still an answer. The player who was seen last comes first.
 */
export async function findPlayers(
  name: string,
  { site, signal }: { site?: Site; signal?: AbortSignal } = {},
): Promise<Player[]> {
  if (!isName(name)) return [];
  const asked: Site[] = site ? [site] : ['lichess', 'chess.com'];
  const answers = await Promise.allSettled(asked.map((one) => SITES[one].findPlayer(name, signal)));
  signal?.throwIfAborted();
  const players = answers.flatMap((answer) =>
    answer.status === 'fulfilled' ? [answer.value] : [],
  );
  const failure = answers.find(isFailure);
  if (players.length === 0 && failure) throw failure.reason;
  if (players.length < 2) return players;
  const [onLichess, onChessCom] = players;
  const choice = await tellApart(onLichess, onChessCom, signal);
  return choice.sort((a, b) => (b.lastSeen ?? 0) - (a.lastSeen ?? 0));
}

/** A site that does not know the name has given an answer. */
const isFailure = (answer: PromiseSettledResult<Player>): answer is PromiseRejectedResult =>
  answer.status === 'rejected' && (answer.reason as GamesProblem).reason !== 'not-found';

/**
 * If the name exists twice, the visitor has to choose, and a rating helps. At Chess.com it costs a request, so nobody
 * else waits for it. Many names are taken by accounts without a single game, and those are not worth a question.
 */
async function tellApart(
  onLichess: Player,
  onChessCom: Player,
  signal?: AbortSignal,
): Promise<Player[]> {
  if (!onLichess.rating) return [onChessCom];
  try {
    const rating = await chessCom.findRating(onChessCom.name, signal);
    return rating ? [onLichess, { ...onChessCom, rating }] : [onLichess];
  } catch {
    signal?.throwIfAborted();
    return [onLichess, onChessCom];
  }
}

export interface LoadOptions {
  /**
   * Only games that ended after this moment. Take `playedAt` of the newest game that is known already and not the
   * last visit, because Chess.com can publish a game hours after it ended.
   */
  since?: number;
  /** How many finished games to look at */
  limit?: number;
  /** Gets every game as soon as it has arrived, the newest first. Nobody has to wait for all of them. */
  onGame?: (game: PlayedGame) => void;
  signal?: AbortSignal;
}

/** Newest first. Empty if there are no games, or no new ones. */
export async function loadGames(
  { site, name }: Player,
  { since = 0, limit = 30, onGame, signal }: LoadOptions = {},
): Promise<PlayedGame[]> {
  const games: PlayedGame[] = [];
  for await (const game of SITES[site].loadGames(name, { since, limit, signal })) {
    // Games of a whole month arrive at once, and the page may have seen enough after the first one.
    signal?.throwIfAborted();
    games.push(game);
    onGame?.(game);
  }
  return games.sort((a, b) => (b.playedAt ?? 0) - (a.playedAt ?? 0));
}
