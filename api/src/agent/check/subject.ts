import type { Color } from '../../contract';
import { findActor, type Noun, type Sentence } from './language';
import { isShown, type Statement } from './statement';

// Finds out who does something in a sentence: "it", "this", "which" and a verb behind "and" stand for a piece that was named before.

export interface Subject {
  /** Pieces that can be meant. What the text says has to be true for one of them. Empty if no piece is named. */
  pieces: Noun[];
  /** If only a side is named: 'White protects the pawn' */
  actor?: Color;
  /** Whether the piece or a pronoun stands right in front of the verb */
  isClear?: boolean;
  /** 'What protects your king?' says nothing about anybody. */
  isAsked?: boolean;
}

const HELPERS = "(?:\\s|\\b(?:is|are|was|were|be|been|being|gets?|can|could|will|would|may|might|must|should|now|then|also|both|simply|just|still|suddenly|immediately|already|even|only|safely|easily|quietly|again|always|has|have|had|to|threatens?|threatening|wants?|tr(?:y|ies)|directly|at once|not|never|no longer|cannot|can't|doesn't|don't|does|do|did|stays?|remains?|keeps?)\\b)*";
const IS_BOUND = new RegExp(`^(?:,? (?:which|that|who)\\b)?${HELPERS}$`);
const PRONOUN = new RegExp(`\\b(?:it|(?:this|that|the)(?: move)|this|that|they|he|she)\\b${HELPERS}$`);
/** 'It gives check and …': the pronoun stands in front of an earlier verb. */
const BEGINS_WITH_PRONOUN = /(?:^|[,:] |\b(?:and|but|so|then|there|from there) )(?:it|this|that|which)\b/;
const ASKS = new RegExp(`\\b(?:what|who|which(?: of)?(?: \\w+){0,3}?)\\b${HELPERS}$`);

const isSame = (one: Noun, two: Noun) => one.kind === two.kind && one.square === two.square && one.color === two.color;

const ARRIVES = new RegExp(`^${HELPERS}(?:takes?|took|taking|captures?|captured|recaptures?|grabs?)${HELPERS}$`);

/** After 'the king takes the queen on d8' the king is on d8. */
function arrive(noun: Noun, { text, nouns }: Pick<Sentence, 'text' | 'nouns'>): Noun {
  const taken = nouns.find(({ start }) => start > noun.end);
  return taken?.square !== undefined && ARRIVES.test(text.slice(noun.end, taken.start)) ? { ...noun, square: taken.square } : noun;
}

/** The piece that did something last, and the one that was named last. "It" can mean both. */
function pickCandidates(sentences: Pick<Sentence, 'text' | 'nouns'>[]): Noun[] {
  let doer: Noun | undefined, named: Noun | undefined;
  for (const sentence of sentences) {
    const active = sentence.nouns.filter(({ isActive }) => isActive).pop();
    doer = active ? arrive(active, sentence) : doer;
    named = sentence.nouns[sentence.nouns.length - 1] ?? named;
  }
  return [...(doer ? [doer] : []), ...(named && (!doer || !isSame(doer, named)) ? [named] : [])];
}

/** 'The rook' after 'Re1' is the rook on e1, as long as the text has not gone on to another move. */
function locate(noun: Noun, { text, nouns, earlier }: Statement): Noun {
  if (noun.square !== undefined || !noun.kind) return noun;
  const own = { text, nouns: nouns.filter(({ end }) => end <= noun.start) };
  const known = [...earlier, own].map((sentence) => sentence.nouns.filter(({ hasMoved }) => hasMoved).pop()).filter((moved) => moved !== undefined).pop();
  return known?.kind === noun.kind && isShown(known.color, noun.color) ? { ...noun, square: known.square, color: noun.color ?? known.color } : noun;
}

/** Who does what the verb at this place says */
export function findSubject(statement: Statement, start: number): Subject {
  const { text, nouns, earlier, side } = statement, words = text.slice(0, start), isQuestion = /\?["')]?$/.test(text);
  if (isQuestion && ASKS.test(words)) return { pieces: [], isAsked: true };
  const before = nouns.filter(({ end }) => end <= start), last = before[before.length - 1];
  const place = (pieces: Noun[]): Subject => ({ pieces: pieces.map((noun) => locate(noun, statement)) });
  if (last && IS_BOUND.test(words.slice(last.end))) return { ...place(before.filter(({ end }) => end === last.end)), isClear: true };
  if (isQuestion) return { pieces: [], isAsked: true };

  const pronoun = PRONOUN.exec(words);
  if (pronoun) {
    return { ...place(pickCandidates([...earlier, { text, nouns: before.filter(({ end }) => end <= pronoun.index) }])), isClear: true };
  }
  // "But taking it costs a rook": nobody in particular takes it.
  if (/^\w+ing\b/.test(text.slice(start)) && /(?:^|\b(?:and|but|because|that|so|by|of|after|before|when|if|than|then|like) )$/.test(words)) return { pieces: [] };
  const actor = findActor(statement, start), active = before.filter(({ isActive }) => isActive).pop();
  // "After the queen leaves, White takes the rook": White does it, not the queen
  if (actor && actor.end > (active?.end ?? -1)) return { pieces: [], actor: actor.color };
  if (active) return place([arrive(active, statement)]);
  if (BEGINS_WITH_PRONOUN.test(words)) return place(pickCandidates(earlier));
  if (words.trim()) return { pieces: [] };
  // "Protects the pawn." goes on with the piece from before, "Protect the pawn." is advice.
  return /^\w+(?:s|ed)\b/.test(text) ? place(pickCandidates(earlier)) : { pieces: [], actor: side };
}

/** 'it' and 'them' behind a verb: the piece that was named last, but not the one that does something */
export function findMeant({ nouns, earlier }: Statement, start: number, { pieces }: Subject): Noun[] {
  // 'The bishop on g4 is attacked, but the bishop takes it': both are the same bishop
  const canBeSame = (one: Noun, two: Noun) => one.kind === two.kind && isShown(one.color, two.color) && (one.square === undefined || two.square === undefined || one.square === two.square);
  const isOther = (noun: Noun) => !pieces.some((piece) => canBeSame(piece, noun)), own = nouns.filter((noun) => noun.end <= start && isOther(noun)).slice(-1);
  return own.length > 0 ? own : pickCandidates(earlier).filter(isOther);
}
