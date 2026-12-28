import type { Color, Game, GameMove } from '../contract';
import { Chess, DEFAULT_POSITION, type Move } from 'chess.js';
import { NAME } from './words';
import { movesNamed } from './notation';

/** Something is wrong with the game. The message is a sentence for the visitor. */
export class GameError extends Error {
  override name = 'GameError';
}

const MOST_PLIES = 300;

/** Letters for king, queen, rook, bishop and knight: English, German, Dutch, French, Spanish and Italian */
const LANGUAGES = ['KQRBN', 'KDTLS', 'KDTLP', 'RDTFC', 'RDTAC'];
const LOOKS_LIKE_A_MOVE = /^([A-Z])?[a-h]?[0-9]?[x:-]?[a-i][0-9](=?[A-Z])?[+#]*$/i;
const CASTLING = /^[o0]-?[o0](-?[o0])?[+#]*$/i;
const HEADER = /\[\s*(\w+)\s*"((?:[^"\\]|\\.)*)"\s*\]/y;
/** '(2... Nf6' and not the end of 'I lost :(' */
const VARIATION = /^\(\s*(\d+\.|[KQRBNO]|[a-h][1-8x])/;
const POSITION = /(?:[pnbrqk1-8]+\/){7}[pnbrqk1-8]+/i;
/** Names and places are shorter. Whoever sends more wants to keep the page busy. */
const LONGEST_HEADER = 200;

interface Pasted {
  headers: Map<string, string>;
  moves: string[];
  result?: string;
  /** The number in front of the first move */
  start?: number;
  hasLink: boolean;
  hasPosition: boolean;
}

export function readGame(text: string): Game {
  const plain = simplify(text);
  const pasted = split(plain);
  refuseOtherStarts(pasted);
  if (pasted.moves.length === 0) throw new GameError(noMoves(plain, pasted));

  const toEnglish = translator(pasted.moves);
  const moves = replay(pasted.moves, (chess, written, name) => {
    const move = toEnglish(written);
    const exact = attempt(() => chess.move(move, { strict: true }));
    if (exact) return exact;
    const found = movesNamed(chess, move);
    if (found.length > 1) throw new GameError(`${name} can mean ${found.map((one) => one.san).sort().join(' or ')}. Write it like that and paste the game again.`);
    if (found.length === 0 && chess.history().length === 0 && (pasted.start ?? 1) > 1) {
      throw new GameError(`This text starts with move ${pasted.start}. Paste the whole game, from move 1 on.`);
    }
    return found[0] && chess.move(found[0]);
  });
  const { headers } = pasted;
  return {
    white: showable(headers.get('White')),
    black: showable(headers.get('Black')),
    event: showable(headers.get('Event')),
    year: /\b(1[4-9]|20)\d\d\b/.exec(headers.get('Date') ?? headers.get('UTCDate') ?? '')?.[0],
    result: resultOf(moves, pasted.result ?? headers.get('Result')),
    moves,
  };
}

/** From UCI moves: 'e2e4', 'e7e8q' */
export function fromMoves(moves: string[]): Game {
  if (moves.length === 0) throw new GameError('There are no moves in this game.');
  const game = replay(moves, (chess, uci) => attempt(() => chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.slice(4) || undefined })));
  return { result: resultOf(game), moves: game };
}

/** `play` makes the move on the board and returns it, or nothing if the text is no legal move. */
function replay(moves: string[], play: (chess: Chess, text: string, name: string) => Move | undefined): GameMove[] {
  if (moves.length > MOST_PLIES) {
    throw new GameError(`This game is too long. Up to ${MOST_PLIES / 2} moves for each side work here.`);
  }
  const chess = new Chess();
  return moves.map((text, index) => {
    const color: Color = index % 2 === 0 ? 'white' : 'black';
    const name = `Move ${Math.floor(index / 2) + 1} for ${NAME[color]}, ${text.slice(0, 12)},`;
    const move = play(chess, text, name);
    if (!move) throw new GameError(`${name} ${whyNot(chess)}`);
    return { ply: index + 1, color, san: move.san, uci: move.lan, before: move.before, after: move.after };
  });
}

function whyNot(chess: Chess): string {
  if (chess.isCheckmate() || chess.isStalemate()) {
    return `comes after the end of the game. It was already ${chess.isCheckmate() ? 'checkmate' : 'stalemate'}. Delete what follows and paste the game again.`;
  }
  return 'is not possible in this position. Check this move and the ones before it, then paste the game again.';
}

/** chess.js throws if a move is not legal. */
function attempt(play: () => Move): Move | undefined {
  try {
    return play();
  } catch {
    return undefined;
  }
}

function resultOf(moves: GameMove[], written?: string): Game['result'] {
  const last = moves[moves.length - 1];
  if (last?.san.endsWith('#')) return last.color === 'white' ? '1-0' : '0-1';
  return written === '1-0' || written === '0-1' || written === '1/2-1/2' ? written : undefined;
}

/** One way to write everything that books, chats and phones write in many ways */
const simplify = (text: string): string => text
  .replace(/[\u200b-\u200f\u2060\ufe0e\ufe0f\ufeff]/g, '')
  .replace(/\r\n?/g, '\n')
  .replace(/[\u00a0\u2000-\u200a\u202f]/g, ' ')
  .replace(/[“”„«»]/g, '"')
  .replace(/[‐-―−]/g, '-')
  .replace(/×/g, 'x')
  .replace(/½(-½)?/g, '1/2-1/2')
  .replace(/[♔♚]/g, 'K').replace(/[♕♛]/g, 'Q').replace(/[♖♜]/g, 'R').replace(/[♗♝]/g, 'B').replace(/[♘♞]/g, 'N').replace(/[♙♟]/g, '');

function split(text: string): Pasted {
  const pasted: Pasted = { headers: new Map(), moves: [], hasLink: false, hasPosition: false };
  const lastClosing = text.lastIndexOf(')');
  let at = 0;
  while (at < text.length && pasted.moves.length <= MOST_PLIES) {
    const sign = text.charAt(at);
    if (sign === '[') {
      if (pasted.moves.length > 0) break;
      HEADER.lastIndex = at;
      const header = HEADER.exec(text);
      if (header) pasted.headers.set(header[1] ?? '', header[2] ?? '');
      at = header ? HEADER.lastIndex : after(text, ']', at);
    } else if (sign === '{') {
      if (!text.includes('}', at)) throw new GameError('A comment starts with { and never ends. Add a } or delete the comment, then paste the game again.');
      at = after(text, '}', at);
    } else if (sign === '(') {
      at = at < lastClosing || VARIATION.test(text.slice(at, at + 20)) ? afterVariation(text, at) : at + 1;
    } else if (sign === ';' || (sign === '%' && (at === 0 || text.charAt(at - 1) === '\n'))) {
      at = after(text, '\n', at);
    } else {
      const word = /^[^\s[{(;]+/.exec(text.slice(at, at + 200))?.[0] ?? sign;
      at += word.length;
      if (!takeWord(pasted, word)) break;
    }
  }
  return pasted;
}

function after(text: string, sign: string, from: number): number {
  const found = text.indexOf(sign, from);
  return found < 0 ? text.length : found + 1;
}

function afterVariation(text: string, from: number): number {
  let depth = 0;
  for (let at = from; at < text.length; at++) {
    const sign = text.charAt(at);
    if (sign === '{') at = after(text, '}', at) - 1;
    if (sign === '(') depth++;
    if (sign === ')' && --depth === 0) return at + 1;
  }
  throw new GameError('A variation starts with ( and never ends. Add a ) or delete the variation, then paste the game again.');
}

/** False if the game is over and everything after this word belongs to something else */
function takeWord(pasted: Pasted, word: string): boolean {
  if (/:\/\/|^www\./.test(word)) {
    pasted.hasLink = true;
    return true;
  }
  if (POSITION.test(word)) {
    // Its other fields follow, and 'e3' is a square there and no move.
    pasted.hasPosition = true;
    return false;
  }
  if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(word)) {
    pasted.result = word;
    return pasted.moves.length === 0;
  }
  const [, digits, dots, rest = ''] = /^(\d+)(\.+|…|(?=[a-zA-Z]))(.*)$/.exec(word) ?? [undefined, undefined, undefined, word];
  if (digits !== undefined) {
    if (Number(digits) === 1 && dots === '.' && pasted.moves.length > 1) return false;
    if (pasted.moves.length === 0) pasted.start = Number(digits);
  }
  const move = rest
    .replace(/[!?]/g, '')
    .replace(/^[^a-z0-9]+|[^a-z0-9+#]+$/gi, '')
    .replace(/(?<=\d)e\.?p$/, '');
  if (CASTLING.test(move) || (LOOKS_LIKE_A_MOVE.test(move) && !/^[A-E]\d\d$/.test(move))) pasted.moves.push(move);
  return true;
}

function refuseOtherStarts({ headers }: Pasted): void {
  const variant = headers.get('Variant') ?? 'Standard';
  if (/960|fischer/i.test(variant)) throw new GameError('This is a Chess960 game. Only games from the normal starting position work here.');
  if (!/^(standard|chess|normal|from position)$/i.test(variant)) {
    throw new GameError(`This game has other rules (${showable(variant) ?? 'a variant'}). Only normal chess works here.`);
  }
  const position = headers.get('FEN');
  if (position && position.split(' ')[0] !== DEFAULT_POSITION.split(' ')[0]) {
    throw new GameError('This game starts from a position that was set up. Only games from the normal starting position work here.');
  }
}

function noMoves(text: string, { hasLink, hasPosition }: Pasted): string {
  if (hasPosition) return 'This is a single position. Paste the moves of a whole game, from move 1 on.';
  if (hasLink) return 'This is only a link. Open the game there, copy its PGN and paste it here.';
  if (text.trim() === '') return 'Paste the moves of a game first, for example 1. e4 e5 2. Nf3 Nc6.';
  return 'There are no moves in this text. Paste the moves of a game, for example 1. e4 e5 2. Nf3 Nc6.';
}

/** Games from other countries use other letters for the pieces. */
function translator(moves: string[]): (move: string) => string {
  const used = new Set(moves.map((move) => /^[A-Z](?=[a-h1-8x:-])/.exec(move)?.[0]).filter((letter) => letter && letter !== 'O'));
  const english = 'KQRBN';
  const letters = [`${english}P`, ...LANGUAGES].find((language) => [...used].every((letter) => language.includes(letter ?? ''))) ?? english;
  return (move) => move.replace(/[A-Z]/g, (letter) => english.charAt(letters.indexOf(letter)) || letter);
}

/** Names come from strangers and are shown on the page. */
function showable(value: string | undefined): string | undefined {
  const clean = (value ?? '')
    .slice(0, LONGEST_HEADER)
    .replace(/<[^>]*>/g, '')
    .replace(/\S+:\/\/\S*/g, '')
    .replace(/[^\p{L}\p{M}\p{N} .,'’()#&_-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  return /[\p{L}\p{N}]/u.test(clean) ? clean.slice(0, 40).trim() : undefined;
}
