import type { Color } from '../../contract';
import { other, squareOf, type Kind } from '../../chess/board';
import { findSteps, type Scene, type Step } from '../scene';

// Reads the parts of a sentence that say something about the board: moves, pieces, squares and the side that acts.
// It knows the simple English of a chess lesson and nothing else. What it does not understand, it does not judge.

/** 'your knight on f3', or a move, which stands for the piece that made it */
export interface Noun {
  /** Undefined for 'a piece' */
  kind?: Kind;
  color?: Color;
  square?: number;
  /** 'the b-pawn' */
  file?: number;
  count: number;
  /** Whether it does something or was moved: 'the rook' in 'the rook takes the pawn' and in 'move the rook to e1', but not 'the pawn' */
  isActive: boolean;
  /** Whether the text moves it to its square: 'the rook goes to e1', or the move Re1 */
  hasMoved: boolean;
  start: number;
  end: number;
}

/** A move as it is written in a text */
export interface WrittenMove {
  text: string;
  san: string;
  number?: number;
  steps: Step[];
  start: number;
  end: number;
}

export interface Sentence {
  /** Lower case. Every move is replaced by signs of the same length, so 'Nb5' does not look like the square b5. */
  text: string;
  moves: WrittenMove[];
  /** Pieces and moves in the order of the sentence */
  nouns: Noun[];
  side: Color;
}

const SQUARE = '[a-h][1-8]';
const KINDS: Record<string, Kind> = { pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q', king: 'k' };
const COUNTS: Record<string, number> = { two: 2, both: 2, three: 3, four: 4 };

// ------------------------------------------------------------------- moves

const MOVE = /(?:(?<![\w.])(\d{1,3})\s?(?:\.{1,3}|…)\s?)?(?<![A-Za-z0-9])(O-O-O|O-O|0-0-0|0-0|[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8](?:=?[QRBN])?|[a-h][1-8](?:=[QRBN])?)([+#]?)(?![A-Za-z0-9])/g;
/** In front of 'e5' these words tell that it is a pawn move and not a square. */
const MOVE_COMES = /\b(?:play|plays|played|playing|after|move|moves|instead of|then|answers?|answered|repl(?:y|ies)|push(?:es)?|considered?|chose|choose|tr(?:y|ies|ied)|with|(?:move|better|best|answer|idea) (?:is|was))\s*:?\s*["“]?$/i;
const IS_SQUARE = /\bsquare (?:is|was)\s*$/i;
/** 'h3 is a good move', 'and h3 loses a pawn': at the start of a clause, a square that acts is a pawn move, if the engine's lines have it. */
const CLAUSE_OPENS = /(?:^|[,:]|\b(?:and|but|that|because|so|then|move|now|like))\s*["“]?$/i;
const MOVE_ACTS = /^ (?:(?:is|was) (?:an? |the (?:best|right|wrong|better) )|(?:loses|lost|wins|won|fails|looks|attacks|allows|gives|lets|chases|weakens|drops|costs|runs|walks|threatens|does|seems|only|also|just)\b)/;

export function readMoves(text: string, scene: Scene): WrittenMove[] {
  return [...text.matchAll(MOVE)].flatMap((match): WrittenMove[] => {
    const [whole, number, san = '', sign] = match, start = match.index, before = text.slice(0, start);
    const steps = findSteps(san, scene), end = start + whole.length;
    const isBareSquare = /^[a-h][1-8]$/.test(san) && !number && !sign, isActing = steps.length > 0 && CLAUSE_OPENS.test(before) && MOVE_ACTS.test(text.slice(end));
    if (isBareSquare && !isActing && (!MOVE_COMES.test(before) || IS_SQUARE.test(before))) return [];
    return [{ text: whole, san: `${san}${sign}`, ...(number && { number: Number(number) }), steps, start, end }];
  });
}

// ------------------------------------------------------------------ pieces

const STARTS = "(?:white|black)(?:'s)?|(?:(?:your|the) )?opponent's|the|an?|your|my|his|her|their|its|this|both|two|three|four|any|every|each|another|one|no";
/** Without an article, only these can stand in front of a piece: 'undefended pieces' */
const BARE = 'enemy|undefended|unprotected|loose|free|other|extra|new|smaller|bigger|own';
/** These words cannot stand between an article and a piece. */
const ENDS_PHRASE = 'the|an?|your|my|his|her|its|their|and|or|but|with|by|to|on|onto|into|in|from|at|after|before|when|while|because|if|that|which|so|then|than|as|for|of|is|are|was|were|has|have|had|will|would|can|could|it|this|they|he|she|you|white|black|not|no|king|queen|rook|bishop|knight|pawn|piece|takes?|taking|attacks?|attacking|wins?|loses?|protects?|move|check|game|side|exchange';
const WORD = `(?:(?!(?:${ENDS_PHRASE})s?\\b)[a-z][a-z'-]* |${SQUARE}[ -]|[a-h]-)`;
const PHRASE = `((?:(?:${STARTS}) (?:(?:${STARTS}) )?${WORD}{0,3}|(?:(?:${BARE}) |${SQUARE}[ -]|[a-h]-)*))(king|queen|rook|bishop|knight|pawn|piece)(s?)\\b(?!')`;
const LINKS = 'is|are|was|were|stands?|sits?|stood|sat|stays?|remains?|standing|sitting|that|which|now|still|already|also|alone|left|back|only|safely|again|right|just|currently|undefended|unprotected|loose|trapped|pinned|stuck|safe';
const MOVES_ON = 'goes|go|going|moves?|moved|moving|jumps?|jumped|jumping|comes?|came|coming|retreats?|retreated|returns?|returned|slides?|lands?|landed|landing|steps?|runs?|escapes?|gets?|heads?|advances?|pushes|pushed|swings?|hops?|leaps?|arrives?|back|over|out|up|down|away|straight|can|could|will|would|must|should|may|might|has|had|then|first|simply';
const PLACE = `(?: (?:(?:${LINKS}) )*(?:on|at) (?:the square )?(${SQUARE})| (?:(?:${MOVES_ON}) )*(?:to|onto|into|on) (?:the square )?(${SQUARE})| (${SQUARE}))`;
const NOUN = new RegExp(`(?<![\\w'])${PHRASE}(?:${PLACE}(?: and (${SQUARE}))?)?`, 'g');
/** 'jumps to e5' behind 'the knight on f3' */
const GOES_ON = new RegExp(`^ (?:(?:${MOVES_ON}) )+(?:to|onto|into|on) (?:the square )?(${SQUARE})\\b`);

const readColor = (words: string, side: Color): Color | undefined => {
  if (/\bopponent's\b/.test(words)) return other(side);
  if (/\byour\b/.test(words)) return side;
  if (/\bwhite\b/.test(words)) return 'white';
  return /\bblack\b/.test(words) ? 'black' : undefined;
};

type Named = Omit<Noun, 'isActive'>;

function readPieces(text: string, side: Color): Named[] {
  return [...text.matchAll(NOUN)].flatMap((match): Named[] => {
    const [whole, words = '', name = '', , ...places] = match, start = match.index, end = start + whole.length;
    const inFront = new RegExp(`\\b(${SQUARE})\\b`).exec(words)?.[1];
    // 'From e7 the knight attacks', 'on f3, the queen guards'
    const ahead = new RegExp(`\\b(?:from|on|at) (${SQUARE}),? $`).exec(text.slice(0, start))?.[1];
    const file = /(?:^|\s)([a-h])-$/.exec(words)?.[1];
    const [first = inFront ?? ahead, second] = places.filter(Boolean);
    const noun: Named = {
      ...(file && { file: 'abcdefgh'.indexOf(file) }), ...(KINDS[name] && { kind: KINDS[name] }), color: readColor(words, side), ...(first && { square: squareOf(first) }),
      count: COUNTS[/\b(?:two|both|three|four)\b/.exec(words)?.[0] ?? ''] ?? 1, hasMoved: !!places[1], start, end,
    };
    if (second) return [{ ...noun, count: 1 }, { ...noun, count: 1, square: squareOf(second) }];
    const [onward, target] = GOES_ON.exec(text.slice(end)) ?? [];
    return onward && target ? [noun, { ...noun, square: squareOf(target), hasMoved: true, start: end, end: end + onward.length }] : [noun];
  });
}

const toNoun = ({ steps: [step], start, end }: WrittenMove): Named[] => (step ? [{ kind: step.piece.kind, color: step.color, square: step.to, count: 1, hasMoved: true, start, end }] : []);

const OPENS_CLAUSE = /(?:^|[.,;:("~]|\b(?:and|but|so|then|that|which|because|while|when|after|before|if|where|since|as|now|here|once|until|why|how|does|do|did|can|could|is|are|was|were|will|would|also|only|even|better|best))\s*$/;
const MOVES_IT = /\b(?:mov(?:es?|ed|ing)|brings?|bringing|brought|puts?|putting|plac(?:es?|ed|ing)|plays?|played|playing|push(?:es|ed|ing)?|sends?|sent|slides?|swings?|develop(?:s|ed|ing)?|retreats?|with)\s*$/;
const BEGINS_CLAUSE = /^ (?:is|are|was|were|has|have|can|cannot|will|would|must|gets?|now|then|(?!(?:at|as|on|in|with|for|by|to|from|of|and|or|its|this|always)\b)[a-z]+(?:s|ed))\b/;

/** Finds out which pieces do something. A piece that somebody moves belongs to the one who moves it. */
function markActive(text: string, side: Color, named: Named[], moves: WrittenMove[]): Noun[] {
  const nouns: Noun[] = [];
  for (const noun of named) {
    const previous = nouns[nouns.length - 1], words = text.slice(0, noun.start), isMoved = MOVES_IT.test(words);
    const isListed = !!previous && /^(?:,? (?:and|or)|,) ?(?:also )?$/.test(text.slice(previous.end, noun.start));
    const isActive = moves.some(({ start }) => start === noun.start) || previous?.end === noun.start
      || (isListed ? previous.isActive || BEGINS_CLAUSE.test(text.slice(noun.end)) : isMoved || OPENS_CLAUSE.test(words));
    const isAdvice = /(?:^|[,:]\s*|\b(?:and|then|so|better) )(?:move|bring|put|place|play|push|send|slide|swing|develop|retreat) $/.test(words);
    const color = noun.color ?? (isMoved ? findActor({ text, side }, noun.start)?.color ?? (isAdvice ? side : undefined) : undefined);
    nouns.push({ ...noun, color, isActive });
  }
  return nouns;
}

export function readSentence(original: string, scene: Scene): Sentence {
  const { side } = scene, moves = readMoves(original, scene);
  const masked = moves.reduce((text, { start, end }) => text.slice(0, start) + '~'.repeat(end - start) + text.slice(end), original);
  const text = masked.toLowerCase().replace(/’/g, "'");
  return { text, moves, side, nouns: markActive(text, side, [...readPieces(text, side), ...moves.flatMap(toNoun)].sort((a, b) => a.start - b.start), moves) };
}

// ------------------------------------------------------- who does it to whom

const CLAUSE_STARTS = '^|[,;:("~]|\\b(?:and|but|so|then|that|after|when|while|if|because|where|once|before|since|now|here|until|as|which|why|how|than|what|does|do|did|can|could|is|are|was|were|has|have|will|would|may|might|should|means|says|lets|sees|for|of them|of these)';
const ACTOR = new RegExp(`(?:${CLAUSE_STARTS})\\s*(white|black|you|(?:your|the) opponent)\\b(?!'s)`, 'g');

const toColor = (word: string, side: Color): Color => (word === 'white' || word === 'black' ? word : word === 'you' ? side : other(side));

/** The side that does something at this place of the sentence: 'White' in 'White jumps to b5 and wins' */
export function findActor({ text, side }: Pick<Sentence, 'text' | 'side'>, end: number): { color: Color; end: number } | undefined {
  const last = [...text.slice(0, end).matchAll(ACTOR)].pop();
  return last && { color: toColor(last[1] ?? '', side), end: last.index + last[0].length };
}

/** The pieces after a verb: 'the king and the queen' in 'attacks the king and the queen' */
export function findObjects({ text, nouns }: Sentence, start: number): Noun[] {
  const objects: Noun[] = [];
  let end = start;
  for (const noun of nouns.filter((other) => other.start >= start)) {
    const between = text.slice(end, Math.max(noun.start, end));
    const isNext = objects.length === 0 ? /^\s*(?:both\s*)?$/.test(between) : /^(?:,| and| or)? ?(?:also )?$/.test(between) || (objects.length > 1 && between === ', and ');
    // "wins a pawn and your king loses its cover": the king is where something new begins
    if (!isNext || (objects.length > 0 && BEGINS_CLAUSE.test(text.slice(noun.end)))) break;
    objects.push(noun);
    end = noun.end;
  }
  return objects;
}

/** 'does not', 'no longer', 'instead of': the sentence says that something does not happen. */
export function isNegated({ text }: Sentence, at: number): boolean {
  const clause = text.slice(0, at).split(/[,;:]|\b(?:but|because|so|then)\b/).pop() ?? '';
  return /\b(?:not|no|never|cannot|nothing|nobody|without|neither|nor|unable|instead of|avoids?|prevents?|stops?|too late)\b|n't\b/.test(clause);
}

/** 'threatens to take', 'could take': it can happen, but it does not have to happen in the line. */
export function isPossibility({ text }: Sentence, at: number): boolean {
  return /\b(?:can|could|would|may|might|to|if|threat|looks?|seems?|ready|able|before|allows?|lets?)\b[^,;:]*$/.test(text.slice(0, at));
}
