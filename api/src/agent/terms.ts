/** Chess words that a pupil may not know, how to tell that a text explains them already, and an explanation */
const TERMS: [name: string, words: RegExp, isExplained: RegExp, explanation: string][] = [
  ['fork', /\bfork/i, /\b(?:at once|at the same time|both|two|second|check and (?:also )?attacks)\b/i, 'A fork is one piece that attacks two others at the same time.'],
  ['pin', /\bpin(?:s|ned)?\b/i, /\b(?:behind|pinned to|(?:cannot|may not|can't) (?:move|take))\b/i, 'A pinned piece cannot move without opening the way to a bigger piece behind it.'],
  ['skewer', /\bskewer/i, /\bbehind\b/i, 'In a skewer, the bigger piece stands in front, and the one behind it is lost when it moves.'],
  ['discovered', /\bdiscovered\b/i, /\b(?:opens|behind|out of the way)\b/i, 'In a discovered attack, one piece moves away and another one behind it attacks.'],
  ['double check', /\bdouble check\b/i, /\b(?:two|both|at the same time)\b/i, 'In a double check, two pieces attack the king at once, so it has to move.'],
];

/** Adds an explanation behind a chess word that a lesson uses for the first time */
export function explainTerms(text: string, known: Set<string>): string {
  const added = TERMS.filter(([name, words, isExplained]) => {
    if (known.has(name) || !words.test(text)) return false;
    known.add(name);
    return !isExplained.test(text);
  });
  return [text, ...added.map(([, , , explanation]) => explanation)].join(' ');
}
