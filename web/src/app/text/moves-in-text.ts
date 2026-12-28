import type { Color, Line, LineMove } from '../../../../api/src/contract';
import type { PieceLetter } from '../pieces/piece';

/** A move that was found in a text, and the line of the engine it belongs to. */
export interface MoveInText {
  move: LineMove;
  line: Line;
  /** Where the move stands in its line */
  index: number;
}
export type TextPart = string | MoveInText;

const SAN =
  /(?:O-O(?:-O)?|[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8](?:=[QRBN])?|[a-h][1-8](?:=[QRBN])?)[+#]?/g;
const PART_OF_A_WORD = /[A-Za-z0-9]/;
const BARE_SQUARE = /^[a-h][1-8]$/;
/** "the pawn on e5" names a square, "plays e5" names a move */
const BEFORE_A_SQUARE = /\b(?:on|to|from|at|of|square|and|or)\s+$/i;

const plain = (san: string): string => san.replace(/[+#]$/, '');

/**
 * Cuts a text into words and moves. A move counts only if one of the lines has it, so a text can never
 * show a position that the engine did not look at. The lines are searched in the order given.
 */
export function findMoves(text: string, lines: Line[]): TextPart[] {
  const parts: TextPart[] = [];
  let [end, last] = [0, undefined as MoveInText | undefined];
  for (const match of text.matchAll(SAN)) {
    const [written, start] = [match[0], match.index];
    if (isInsideWord(text, start, start + written.length)) continue;
    if (BARE_SQUARE.test(written) && BEFORE_A_SQUARE.test(text.slice(0, start))) continue;
    const found = nextInLine(written, last) ?? firstInLines(written, lines);
    if (!found) continue;
    if (start > end) parts.push(text.slice(end, start));
    parts.push(found);
    [end, last] = [start + written.length, found];
  }
  if (end < text.length) parts.push(text.slice(end));
  return parts;
}

function isInsideWord(text: string, start: number, end: number): boolean {
  return PART_OF_A_WORD.test(text[start - 1] ?? '') || PART_OF_A_WORD.test(text[end] ?? '');
}

/** A text that walks along a line names its moves one after the other */
function nextInLine(written: string, last: MoveInText | undefined): MoveInText | undefined {
  const next = last?.line.moves[last.index + 1];
  if (!last || !next || plain(next.san) !== plain(written)) return undefined;
  return { move: next, line: last.line, index: last.index + 1 };
}

function firstInLines(written: string, lines: Line[]): MoveInText | undefined {
  for (const line of lines) {
    const index = line.moves.findIndex((move) => plain(move.san) === plain(written));
    if (index >= 0) return { move: line.moves[index], line, index };
  }
  return undefined;
}

/** A piece of a text as the page draws it: words, or a move with the signs that follow it. */
export type DrawnPart = { text: string } | { found: MoveInText; tail: string };

const TAIL = /^[.,;:!?)”’"']+/;

/** A full stop or a comma after a move stays with the move, so that no line starts with it. */
export function drawParts(parts: TextPart[]): DrawnPart[] {
  const drawn: DrawnPart[] = [];
  for (const part of parts) {
    const before = drawn.at(-1);
    if (typeof part !== 'string') drawn.push({ found: part, tail: '' });
    else if (before && 'found' in before) {
      before.tail = TAIL.exec(part)?.[0] ?? '';
      if (part.length > before.tail.length) drawn.push({ text: part.slice(before.tail.length) });
    } else drawn.push({ text: part });
  }
  return drawn;
}

/** 'Nxe5+' is drawn as a knight and 'xe5+'. Pawn moves and castling have no figure, as in printed books. */
export function splitSan(san: string): { piece?: PieceLetter; rest: string } {
  const piece = /^[KQRBN]/.test(san) ? (san[0].toLowerCase() as PieceLetter) : undefined;
  return piece ? { piece, rest: san.slice(1) } : { rest: san };
}

/** '14.' for White and '14…' for Black, read from the position before the move */
export function numberOf(move: { before: string; color: Color }): string {
  const number = move.before.split(' ')[5] ?? '1';
  return move.color === 'white' ? `${number}.` : `${number}…`;
}
