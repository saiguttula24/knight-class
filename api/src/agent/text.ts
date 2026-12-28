import { findSteps, writeMove, type Scene } from './scene';
import { readMoves } from './check/language';

// Brings what the AI wrote into one form before anybody checks or reads it.

/** Players say that a piece hangs. Pupils may not know the word. */
const unhang = (text: string) => text
  .replace(/\b(a) hanging (?=(?:pawn|knight|bishop|rook|queen|piece)\b)/gi, '$1n unprotected ')
  .replace(/\b(h)anging (?=(?:pawn|knight|bishop|rook|queen|piece)s?\b)/gi, (_, first: string) => (first === 'H' ? 'Unprotected ' : 'unprotected '))
  .replace(/\b(is|are|was|were|left) hanging\b/gi, '$1 without protection')
  .replace(/\bhangs(?= ?(?:[,.]|$|and\b|because\b|on\b))/gi, 'is without protection')
  .replace(/\bh(a|u)ng ((?:(?:your|the|a|an|two|more|own) )*(?:pawn|knight|bishop|rook|queen|piece)s?)\b/gi, (_, vowel: string, pieces: string) => `${vowel === 'u' ? 'left' : 'leave'} ${pieces} without protection`);

/** Removes markdown and signs that do not belong in quiet, plain English */
function clean(text: string): string {
  return unhang(text)
    .replace(/[*_`]|#(?=\s)/g, '')
    .replace(/[“”]/g, '"').replace(/[‘’]/g, "'")
    .replace(/\s*[—–]\s*/g, ', ').replace(/;\s*/g, ', ')
    .replace(/(?<=\w)!+(?=\s|$|")/g, '.')
    // White and Black are sides and not persons.
    .replace(/\b(?:his|her)\b(?= \w)/g, 'their').replace(/\bhim\b/g, 'them')
    .replace(/\s+/g, ' ').trim();
}

/** Writes every move of the engine's lines the way the engine does: '14.Qxb2??' of Black becomes '14… Qxb2'. */
function writeMoves(text: string, scene: Scene): string {
  const withoutSigns = text.replace(/(?<=[a-h][1-8][+#]?|O-O)[!?]+(?=\S|\s+[a-z(])/g, '').replace(/(?<=[a-h][1-8][+#]?)(?:!+\??|\?+!|\?\?+)/g, '');
  return readMoves(withoutSigns, scene).reverse().reduce((result, { san, number, start, end }) => {
    const steps = findSteps(san, scene), step = steps.find((known) => known.number === number) ?? steps[0];
    if (!step) return result;
    const written = number === undefined ? step.move.san : number === step.number ? writeMove(step.move) : `${number}${step.color === 'white' ? '.' : '…'} ${step.move.san}`;
    return result.slice(0, start) + written + result.slice(end);
  }, withoutSigns);
}

export const tidy = (text: string, scene: Scene): string => writeMoves(clean(text), scene);

/** Past tense, with the forms for "you" and for everybody else */
const NOW: Record<string, [you: string, others: string]> = {
  answered: ['answer', 'answers'], played: ['play', 'plays'], moved: ['move', 'moves'], went: ['go', 'goes'], came: ['come', 'comes'],
  took: ['take', 'takes'], captured: ['capture', 'captures'], won: ['win', 'wins'], lost: ['lose', 'loses'], gave: ['give', 'gives'], got: ['get', 'gets'],
  attacked: ['attack', 'attacks'], checked: ['check', 'checks'], threatened: ['threaten', 'threatens'], pinned: ['pin', 'pins'], forked: ['fork', 'forks'],
  was: ['are', 'is'], were: ['are', 'are'], had: ['have', 'has'], could: ['can', 'can'], became: ['become', 'becomes'],
};
const PAST = new RegExp(`\\b(?<!\\b(?:is|are|was|were|be|been|being|get|gets|got|has|have|had|not|looks?|seems?|stays?|remains?)\\s(?:\\w+ly\\s)?)(?:${Object.keys(NOW).join('|')})\\b`, 'g');
const SUBJECT = /\b(?:you|they|both|white|black|it|nothing|nobody|kings?|queens?|rooks?|bishops?|knights?|pawns?|pieces?)\b/gi;
const OWN_MOVE = /^You (?:played|took|captured|moved|pushed|put|brought|castled|attacked|checked|gave)\b/;
/** 'Before this move the game was about equal' is about the game, and stays as it is. */
const BEFORE = /\bbefore\b[^,.:;]*$/i;

/**
 * What follows after the pupil's move comes from the engine. It can happen, but it did not happen in the game:
 * 'You played Nf6. White answered Qb3 and won a pawn.' becomes 'You played Nf6. White answers Qb3 and wins a pawn.'
 */
export function tellAsPossible(text: string): string {
  const start = OWN_MOVE.exec(text)?.[0].length ?? 0;
  return text.slice(0, start) + text.slice(start).replace(PAST, (verb, at: number) => {
    const earlier = text.slice(0, start + at), subject = [...earlier.matchAll(SUBJECT)].pop()?.[0].toLowerCase() ?? '';
    if (BEFORE.test(earlier)) return verb;
    const [you, others] = NOW[verb]!;
    return subject === 'you' || subject === 'they' || subject === 'both' || /[^s]s$/.test(subject) ? you : others;
  });
}

/** The dot after the number of a move does not end a sentence. */
export const splitSentences = (text: string): string[] => text.split(/(?<=[.!?]["')]?)(?<!(?:^|[\s(])\d{1,3}\.)\s+(?=["'(]?[A-Z0-9])/).map((sentence) => sentence.trim()).filter(Boolean);

const readWords = (text: string) => new Set(text.toLowerCase().match(/[a-z]{4,}|[a-h][1-8]/g) ?? []);

/** Whether a sentence says again what another one has said. 'That is a fork.' is too short to count, two moments can have one. */
export function isRepeated(text: string, earlier: string): boolean {
  const words = readWords(text), known = readWords(earlier);
  return words.size >= 3 && [...words].filter((word) => known.has(word)).length >= Math.max(words.size, known.size) * 0.8;
}

const CONTINUES = /^(?:this|that|these|it|its|then|so|but|because|however|now|and|also|therefore|after that|otherwise|instead)\b/i;

/** Takes the wrong sentences out, and the ones that lean on them: "This wins a rook" means nothing without the sentence before it. */
export function dropSentences(sentences: string[], isWrong: (sentence: string) => boolean): string[] {
  let isGapBefore = false;
  return sentences.filter((sentence) => {
    isGapBefore = isWrong(sentence) || (isGapBefore && CONTINUES.test(sentence));
    return !isGapBefore;
  });
}

export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;
export const list = (words: string[]) => (words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}` : words.join(''));
