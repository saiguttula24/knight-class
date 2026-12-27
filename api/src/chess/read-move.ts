import { Chess, type Move, type PieceSymbol } from 'chess.js';
import { movesNamed } from './notation';

const PIECES: [RegExp, PieceSymbol][] = [
  [/^pawns?$/, 'p'], [/^(knights?|horses?)$/, 'n'], [/^bishops?$/, 'b'], [/^(rooks?|towers?)$/, 'r'], [/^queens?$/, 'q'], [/^kings?$/, 'k'],
];
const TAKE = /^(takes?|took|taken|taking|captures?|captured|capturing|grabs?|grabbed|grabbing|eats?|recaptures?|x)$/;
const SQUARE = /^[a-h][1-8]$/;

/** Part of a sentence about one piece: 'the knight on f3', 'the f3 knight', 'e5' */
interface Mention {
  piece?: PieceSymbol;
  square?: string;
}

/**
 * The move that a text means, as UCI: 'Nxe5', 'f3e5', 'knight takes e5', 'why not take the pawn on b2?'.
 * Undefined if it names no legal move, or if it could mean more than one.
 */
export function readMove(fen: string, text: string): string | undefined {
  const chess = new Chess(fen);
  const words = text.split(/[^A-Za-z0-9+#=:-]+/).filter(Boolean);
  const isSentence = words.some((word) => TAKE.test(word.toLowerCase()) || pieceNamed(word));
  const written = words.filter((word) => !isSentence || !SQUARE.test(word.toLowerCase())).map((word) => only(movesNamed(chess, word))).filter((move) => move !== undefined);
  return only(written) ?? (written.length === 0 ? only(describedMoves(chess, words.map((word) => word.toLowerCase()))) : undefined);
}

/** The one move that all of these are. A pawn becomes a queen if nothing else is said. */
function only(moves: (Move | string)[]): string | undefined {
  const names = [...new Set(moves.map((move) => (typeof move === 'string' ? move : move.lan)))];
  const queens = names.filter((name) => name.length === 5 && name.endsWith('q'));
  if (names.length === 4 && queens.length === 1 && names.every((name) => name.slice(0, 4) === queens[0]?.slice(0, 4))) return queens[0];
  return names.length === 1 ? names[0] : undefined;
}

function describedMoves(chess: Chess, words: string[]): Move[] {
  const legal = chess.moves({ verbose: true });
  if (words.some((word) => /^castl(e|es|ing)$/.test(word))) return castlingMoves(legal, words.join(' '));

  const verb = words.findIndex((word) => TAKE.test(word));
  if (verb >= 0) return captures(legal, words, verb);

  const squares = words.filter((word) => SQUARE.test(word));
  const to = words[words.indexOf('to') + 1];
  if (words.includes('to') && to && SQUARE.test(to)) return movesOf(legal, mentionIn(words.slice(0, words.indexOf('to'))), to);
  if (words.length === 2 && squares.length === 2) return movesOf(legal, { square: squares[0] }, squares[1]);
  const direct = words.find((word, index) => SQUARE.test(word) && pieceNamed(words[index - 1]));
  return direct ? movesOf(legal, mentionIn(words.slice(0, words.indexOf(direct))), direct) : checks(legal, words);
}

function castlingMoves(legal: Move[], text: string): Move[] {
  const isLong = /long|queen/.test(text);
  const isShort = /short|king ?side/.test(text);
  return legal.filter((move) => (move.isKingsideCastle() && !isLong) || (move.isQueensideCastle() && !isShort));
}

/** 'knight takes e5', 'take the pawn on b2 with the queen', 'can the pawn be taken by the knight' */
function captures(legal: Move[], words: string[], verb: number): Move[] {
  const [before, after] = [words.slice(0, verb), words.slice(verb + 1)];
  const isPassive = /^(taken|captured)$/.test(words[verb] ?? '') && before.some((word) => /^(be|been|is|was|get|gets)$/.test(word));
  const split = after.findIndex((word) => word === 'with' || word === 'by');
  const named = split >= 0 ? after.slice(split + 1) : undefined;
  const taker = mentionIn(named ?? (isPassive ? [] : before));
  const victim = mentionIn(isPassive ? before : split >= 0 ? after.slice(0, split) : after);
  return movesOf(legal, taker, victim.square).filter((move) => move.captured && (!victim.piece || move.captured === victim.piece));
}

function movesOf(legal: Move[], { piece, square }: Mention, to?: string): Move[] {
  return legal.filter((move) => (!piece || move.piece === piece) && (!square || move.from === square) && (!to || move.to === to));
}

/** 'give check with the queen' */
function checks(legal: Move[], words: string[]): Move[] {
  const { piece } = mentionIn(words);
  return piece && words.includes('check') ? legal.filter((move) => move.piece === piece && /[+#]$/.test(move.san)) : [];
}

function mentionIn(words: string[]): Mention {
  return {
    piece: words.map(pieceNamed).filter(Boolean).pop(),
    square: words.filter((word) => SQUARE.test(word)).pop(),
  };
}

const pieceNamed = (word = ''): PieceSymbol | undefined => PIECES.find(([name]) => name.test(word.toLowerCase()))?.[1];
