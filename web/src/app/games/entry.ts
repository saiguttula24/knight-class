import { Chess } from 'chess.js';
import { GameError, readGame } from '../../../../api/src/chess';
import { other } from '../../../../api/src/chess/board';
import type { Game } from '../../../../api/src/contract';
import type { PlayedGame, Site } from './game';
import { loadGame } from './lichess';
import { hasGoodLength } from './moves';
import { GamesProblem } from './problem';
import { seenBy, sideOf, type Whose } from './side';
import { cleanName, isName, ratingOf } from './untrusted';

/** One field takes everything: a name, a link to a profile, a link to a game, or a whole game as text. */
export type Entry =
  | { kind: 'name'; name: string; site?: Site }
  | { kind: 'link'; site: Site; id: string; url: string }
  | { kind: 'game'; text: string }
  | { kind: 'nothing' };

const NOTHING: Entry = { kind: 'nothing' };
/** Apps share a sentence with the link in it, so it can stand anywhere. */
const LINK = /(?:^|[\s("'<])(?:https?:\/\/)?(?:www\.)?(lichess\.org|chess\.com)\/([^\s"'<>),;]+)/i;
/** 'Nf3', 'exd5' or 'e2e4', and 'Sf3' or '♘f3' as other countries and books write it */
const MOVE = /^[A-Z♔-♟]?[a-h]?[1-8]?[x:-]?[a-h][1-8](?:=?[A-Z])?\W*$/;

export function readEntry(text: string): Entry {
  const name = text.trim().replace(/^@/, '');
  if (isName(name)) return { kind: 'name', name };
  const moves = text.split(/[\s.…]+/).filter((word) => MOVE.test(word));
  // A game can have links in its headers, so it comes first.
  if (moves.length > 1) return { kind: 'game', text };
  const [, host, path] = LINK.exec(text) ?? [];
  if (!host) return NOTHING;
  const place = path.replace(/[.!:]+$/, '');
  return host.toLowerCase() === 'lichess.org' ? readLichessPath(place) : readChessComPath(place);
}

function readLichessPath(path: string): Entry {
  const [, name] = /^@\/([\w-]{2,30})(?:[/?#]|$)/.exec(path) ?? [];
  if (name) return { kind: 'name', name, site: 'lichess' };
  // Players see their own game at an address with four more letters. Those are a secret, so they stay out.
  const [, id] = /^(\w{8})(?:\w{4})?(?:\/(?:white|black))?(?:[?#]|$)/.exec(path) ?? [];
  return id ? { kind: 'link', site: 'lichess', id, url: `https://lichess.org/${id}` } : NOTHING;
}

function readChessComPath(path: string): Entry {
  const [, name] = /(?:^|\/)member\/([\w-]{2,30})(?:[/?#]|$)/.exec(path) ?? [];
  if (name) return { kind: 'name', name, site: 'chess.com' };
  const [place, id] =
    /^(?:[^?#]*\/)?game\/(?:[a-z]+\/)?(\d+|[\da-f-]{36})(?![\w-])/.exec(path) ?? [];
  if (!id) return NOTHING;
  return { kind: 'link', site: 'chess.com', id, url: `https://www.chess.com/${place}` };
}

/** A pasted game. Without a side it belongs to the loser, because we win lost games back. */
export function readPasted(text: string, whose: Whose = {}): PlayedGame {
  const game = readText(text);
  const moves = game.moves.map(({ uci }) => uci);
  if (!hasGoodLength(moves)) throw new GamesProblem('not-supported', 'The game is too short');
  const players = {
    white: { name: cleanName(game.white ?? ''), rating: ratingIn(text, 'WhiteElo') },
    black: { name: cleanName(game.black ?? ''), rating: ratingIn(text, 'BlackElo') },
  };
  const last = game.moves.at(-1)!;
  const isDrawn = game.result ? game.result === '1/2-1/2' : new Chess(last.after).isDraw();
  const winner = game.result === '1-0' ? 'white' : game.result === '0-1' ? 'black' : undefined;
  // Without a result, the player who had to move probably gave up, and the visitor wants to win the game back.
  const side = sideOf(whose, players, winner ?? (isDrawn ? undefined : last.color));
  const finished = { players, winner: winner ?? (isDrawn ? undefined : other(side)), moves };
  return {
    ...seenBy(side, { ...finished, ending: endingOf(game, text) }),
    id: `pasted:${hash(side + moves.join())}`,
    from: 'pasted',
  };
}

function readText(text: string): Game {
  try {
    return readGame(text);
  } catch (error) {
    throw error instanceof GameError ? new GamesProblem('unreadable', error.message) : error;
  }
}

/** 'Time forfeit' and 'Normal' at Lichess, 'anna won on time' at Chess.com */
const ENDINGS: [RegExp, PlayedGame['ending']][] = [
  [/^time forfeit$| on time$/i, 'time'],
  [/^abandoned$| abandoned$/i, 'left'],
  [/^normal$| by resignation$/i, 'resigned'],
];

function endingOf({ moves }: Game, text: string): PlayedGame['ending'] {
  if (moves.at(-1)!.san.endsWith('#')) return 'mate';
  const words = headerIn(text, 'Termination');
  return ENDINGS.find(([sign]) => sign.test(words))?.[1] ?? 'unknown';
}

const ratingIn = (text: string, header: string): number | undefined =>
  ratingOf(Number(headerIn(text, header)));

const headerIn = (text: string, name: string): string =>
  new RegExp(`\\[${name} "([^"]*)"`).exec(text)?.[1] ?? '';

/** FNV-1a: the same game gets the same short name on every visit */
function hash(text: string): string {
  let value = 0x811c9dc5;
  for (const sign of text) value = Math.imul(value ^ sign.charCodeAt(0), 0x01000193);
  return (value >>> 0).toString(36);
}

/** A single game behind a link. Chess.com hands out games only month by month, to somebody who knows the player. */
export async function loadLinked(
  { site, id }: { site: Site; id: string; url: string },
  { signal, ...whose }: Whose & { signal?: AbortSignal } = {},
): Promise<PlayedGame> {
  if (site === 'lichess') return loadGame(id, whose, signal);
  throw new GamesProblem('not-supported', 'chess.com has no address for a single game', site);
}
