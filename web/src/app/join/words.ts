import { readEntry } from '../games/entry';
import type { Site } from '../games/game';
import type { Player } from '../games/players';
import type { GamesProblem } from '../games/problem';
import type { Search } from '../kings/kings';
import { sayDay } from '../visit/words';

const SITE_NAME: Record<Site, string> = { lichess: 'Lichess', 'chess.com': 'Chess.com' };

/** Without a site, both of them are asked. */
export const sayPlace = (site?: Site): string => (site ? SITE_NAME[site] : 'Chess.com or Lichess');

/** 'anna on Lichess, 1420, last seen today' */
export function sayPlayer({ name, site, rating, lastSeen }: Player, now: number): string {
  const seen = lastSeen ? `last seen ${sayDay(lastSeen, now)}` : '';
  return [`${name} on ${SITE_NAME[site]}`, rating, seen].filter(Boolean).join(', ');
}

/** 'anna on Lichess and Anna2010 on Chess.com' */
export const sayNames = (players: Player[]): string =>
  players.map(({ name, site }) => `${name} on ${SITE_NAME[site]}`).join(' and ');

/** What else the field understands. Chess.com hands out no single games, and sometimes it is late. */
export function sayWhatWorks(site?: Site): string {
  if (site === 'chess.com')
    return 'A game from today can be missing there for some hours. Then paste all its moves.';
  return site
    ? 'You can also paste a link to a game, or all its moves.'
    : 'You can also paste all moves of a game, or a link to a game on Lichess.';
}

/** What the visitor can do now */
export function sayProblem({ reason, site, message }: GamesProblem, typed: string): string {
  const where = sayPlace(site);
  if (reason === 'busy') return `${where} asks us to wait a minute. Try again then.`;
  if (reason === 'offline') return `No answer from ${where}. Check your connection and try again.`;
  if (reason === 'not-found') return sayNobody(where, typed);
  if (reason === 'unreadable') return message;
  return site === 'chess.com'
    ? 'Chess.com does not hand out single games. Type your name, or paste the moves of the game.'
    : 'This game cannot be won back here. It has to be a finished game of normal chess with 4 to 150 moves.';
}

function sayNobody(where: string, typed: string): string {
  const entry = readEntry(typed);
  if (entry.kind === 'link') return `There is no such game on ${where}. Check the link.`;
  const name = entry.kind === 'name' ? entry.name : typed;
  return `Nobody on ${where} is called “${name.slice(0, 40)}”. Check the spelling.`;
}

/** A quiet line under the shelf while new games are on their way, or if they do not come */
export function saySearch(search: Search): string {
  if (search.state === 'loading')
    return `Looking for new games of ${search.player.name} on ${SITE_NAME[search.player.site]}.`;
  return search.state === 'problem' ? sayProblem(search.problem, '') : '';
}
