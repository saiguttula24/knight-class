import { Chess } from 'chess.js';
import type { PlayedGame } from '../games/game';

// A king as a short text for the end of an address, so that a friend can try it. A move is written as its number in the
// list of all moves that are possible at that moment. There are about 30 of them, so a move needs less than one character.
// All numbers together make one big number. It is written with letters and digits only, because some messengers take other
// signs for the end of a link or for bold text.

const SIGNS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const CODE = /^([0-9A-Za-z]{1,400})([0-9A-Za-z]{2})$/;

const SIDES = ['white', 'black'] as const;
const RESULTS = ['lost', 'drawn', 'won'] as const;
/** A rating has four digits at most. 0 means that nobody knows it. */
const RATINGS = 10_000;
const MOST_PLIES = 300;

/** `ply` is the own move that lost the game. The link has the game up to this move and nothing that came later. */
export function toLink(game: PlayedGame, ply: number): string {
  const facts: Digit[] = [
    { value: SIDES.indexOf(game.side), base: SIDES.length },
    { value: RESULTS.indexOf(game.result), base: RESULTS.length },
    { value: game.opponentRating ?? 0, base: RATINGS },
  ];
  const body = write([...facts, ...numberMoves(game.moves.slice(0, ply))]);
  return body + sumOf(body);
}

/** Undefined if the link is broken. A stranger can have made it, but only possible moves come out of it. */
export function fromLink(code: string): { game: PlayedGame; ply: number } | undefined {
  const [, body, sum] = CODE.exec(code) ?? [];
  if (!body || sumOf(body) !== sum) return undefined;
  const digits = new Digits(body);
  const side = SIDES[digits.take(SIDES.length)];
  const result = RESULTS[digits.take(RESULTS.length)];
  const opponentRating = digits.take(RATINGS) || undefined;

  const chess = new Chess();
  const moves: string[] = [];
  while (digits.areLeft) {
    const possible = listMoves(chess);
    if (possible.length === 0 || moves.length === MOST_PLIES) return undefined;
    moves.push(chess.move(possible[digits.takeMove(possible.length)]).lan);
  }
  // If it is still the turn of this side, its move was never played: the time was over, or somebody gave up.
  const isUnplayed = chess.turn() === side.charAt(0);
  if (moves.length === 0 || (isUnplayed && listMoves(chess).length === 0)) return undefined;

  const id = `pasted:${code}`;
  return {
    game: {
      id,
      from: 'pasted',
      side,
      opponent: '',
      opponentRating,
      moves,
      result,
      ending: 'unknown',
    },
    ply: moves.length + (isUnplayed ? 1 : 0),
  };
}

const listMoves = (chess: Chess): string[] => chess.moves().sort();

/** The first possible move has the number 1, so that 0 can say that no move is left. */
function numberMoves(moves: string[]): Digit[] {
  const chess = new Chess();
  return moves.map((uci) => {
    const possible = listMoves(chess);
    const { san } = chess.move(uci);
    return { value: possible.indexOf(san) + 1, base: possible.length };
  });
}

/** A digit of a number in which every place has its own base, like the hours, minutes and seconds of a time */
interface Digit {
  value: number;
  base: number;
}

function write(digits: Digit[]): string {
  let rest = digits.reduceRight((sum, { value, base }) => sum * BigInt(base) + BigInt(value), 0n);
  let text = '';
  for (; rest > 0n; rest /= 62n) text = SIGNS[Number(rest % 62n)] + text;
  return text;
}

/** Takes the digits out again, the first one first. */
class Digits {
  private rest: bigint;

  constructor(text: string) {
    this.rest = [...text].reduce((sum, sign) => sum * 62n + BigInt(SIGNS.indexOf(sign)), 0n);
  }

  get areLeft(): boolean {
    return this.rest > 0n;
  }

  take(base: number): number {
    const value = Number(this.rest % BigInt(base));
    this.rest /= BigInt(base);
    return value;
  }

  takeMove(count: number): number {
    this.rest -= 1n;
    return this.take(count);
  }
}

/** The biggest prime number that fits into two signs */
const PRIME = 3833;

/** Two signs that notice a broken link. They always change if one sign is wrong or two neighbors have changed places. */
function sumOf(text: string): string {
  const sum = [...text].reduce((rest, sign) => (rest * 61 + SIGNS.indexOf(sign) + 1) % PRIME, 0);
  return SIGNS[Math.floor(sum / 62)] + SIGNS[sum % 62];
}
