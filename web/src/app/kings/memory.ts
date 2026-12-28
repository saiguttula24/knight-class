import type { Topic } from '../../../../api/src/chess/lesson/topic';
import type { PlayedGame } from '../games/game';
import type { Player } from '../games/players';
import { fields, list, ratingOf, text } from '../games/untrusted';
import type { King } from './king';
import type { PackedPoint } from './pack';

/** Everything that the browser knows about the visitor */
export interface Memory {
  players: KnownPlayer[];
  kings: KeptKing[];
  /** Drawn and won games. They come to the shelf only if too few games were lost. */
  spares: PlayedGame[];
}

export type KeptKing = Omit<King, 'point'> & {
  point?: PackedPoint;
  /** What the code found to be the reason for the loss */
  topic?: Topic;
  /** Its place on the shelf: when the game was played, or when the visitor brought a single game here */
  date: number;
  /** When the visitor looked for the key move again for the last time */
  recalledAt?: number;
};

export interface KnownPlayer extends Player {
  /** The last games of this player that were here. Some had nothing to win back, and nobody else remembers them. */
  seen?: string[];
  /** When the newest game ended */
  newest?: number;
  /** When the site answered for the last time, */
  askedAt?: number;
  /** and when the question was for all games and not only for the new ones */
  askedForAllAt?: number;
}

export const NOTHING: Memory = { players: [], kings: [], spares: [] };

const VERSION = 1;

export const write = (memory: Memory): string => JSON.stringify({ version: VERSION, ...memory });

/** Takes only what has the right shape. The rest is broken, or a different version of this page has written it. */
export function read(stored: string | null): Memory {
  const memory = fields(parse(stored));
  if (memory['version'] !== VERSION) return NOTHING;
  return {
    players: list(memory['players']).filter(isPlayer),
    kings: list(memory['kings']).filter(isKing),
    spares: list(memory['spares']).filter(isGame),
  };
}

function parse(stored: string | null): unknown {
  try {
    return JSON.parse(stored ?? '');
  } catch {
    return undefined;
  }
}

const MOVE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
const areMoves = (value: unknown): boolean =>
  Array.isArray(value) && value.every((move) => MOVE.test(text(move)));
const isOneOf = (value: unknown, ...allowed: string[]): boolean => allowed.includes(text(value));
const areNumbers = (...values: unknown[]): boolean => values.every(Number.isFinite);
const isRating = (value: unknown): boolean => value === undefined || ratingOf(value) !== undefined;
/** JavaScript has no date for a number that is too big. */
const isTime = (value: unknown): boolean =>
  value === undefined || (areNumbers(value) && !Number.isNaN(new Date(Number(value)).getTime()));

function isPlayer(value: unknown): value is KnownPlayer {
  const { site, name, seen = [], newest } = fields(value);
  const isKnown = isOneOf(site, 'lichess', 'chess.com') && text(name) !== '';
  return isKnown && Array.isArray(seen) && isTime(newest);
}

function isGame(value: unknown): value is PlayedGame {
  const { id, side, result, moves, opponentRating, playedAt } = fields(value);
  const isKnown = isOneOf(side, 'white', 'black') && isOneOf(result, 'lost', 'drawn', 'won');
  const isWhole = text(id) !== '' && areMoves(moves) && list(moves).length > 0;
  return isKnown && isWhole && isRating(opponentRating) && isTime(playedAt);
}

function isKing(value: unknown): value is KeptKing {
  const { game, look, point, wonBackAt, remembered, date } = fields(value);
  if (!isGame(game) || !Number.isInteger(remembered) || !areNumbers(date)) return false;
  if (look === 'waiting') return true;
  // Only a king that stands can do without a key move.
  const canBeUsed = point ? isPoint(point, game) : areNumbers(wonBackAt);
  return look === 'ready' && canBeUsed;
}

function isPoint(value: unknown, { side, moves }: PlayedGame): boolean {
  const { ply, kind, best, facts, chanceBefore, chanceAfter } = fields(value);
  const { fen, played, better } = fields(facts);
  const { score, line } = fields(best);
  const { cp, mate } = fields(score);
  const isInGame = Number.isInteger(ply) && Number(ply) > 0 && Number(ply) <= moves.length + 1;
  const isMyTurn = Number(ply) % 2 === (side === 'white' ? 1 : 0);
  const isKnown = isOneOf(kind, 'winning', 'open', 'slow', 'time');
  const isWhole = areMoves(line) && areNumbers(cp ?? mate, chanceBefore, chanceAfter);
  const areFactsWhole =
    facts === undefined ||
    (text(fen) !== '' && areMoves(fields(played)['moves']) && areMoves(fields(better)['moves']));
  return isInGame && isMyTurn && isKnown && isWhole && areFactsWhole;
}
