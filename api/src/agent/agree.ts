import type { Line } from '../contract';
import { PIECE } from '../chess/words';
import { findNeeds, type Need } from './needs';
import type { Seen } from './scene';
import { AS_GOOD } from './study';

// Every sentence of an answer can be true for some line of the engine, and the answer can still be wrong for the move that
// the pupil asked about. So the answer as a whole has to agree with what the engine found for this move.

/** 'It is free to take', 'you are still a little better' */
const SOUNDS_GOOD = /\bfree to take\b|\b(?:is|are) free\b|\bstill (?:be )?(?:\w+ ){0,2}?(?:better|winning|ahead|fine|okay)\b|\b(?:good|great|fine|strong) (?:move|idea|choice)\b|\b(?:that|this|it) works\b/i;
const SOUNDS_BAD = /\b(?:mistake|blunder|los(?:e|es|ing)|bad|worse|trouble)\b/i;
const NEGATED = /\b(?:not|never|no longer|isn't|aren't|doesn't|won't|cannot|can't) (?:\w+ ){0,2}?(?:free|good|works?|better|fine|bad|worse|lose)\b/gi;

export function agrees(text: string, { facts, tried }: Seen, asked: string): boolean {
  const { problem, better: [, reason], idea } = findNeeds(facts), told = text.replace(NEGATED, '');
  const isMet = (need?: Need) => !need || need.isMet(text);
  if (asked === facts.better.moves[0]?.san) return isMet(reason);
  if (asked === facts.move.san) return problem.every(isMet) && (idea?.part !== 'problem' || isMet(idea)) && !SOUNDS_GOOD.test(told);

  const line = tried.find(({ moves: [first] }) => first?.san === asked);
  if (!line) return true;
  const isAsGood = facts.better.chance - line.chance <= AS_GOOD;
  return isAsGood ? !SOUNDS_BAD.test(told) : !SOUNDS_GOOD.test(told) && namesAnswer(text, line);
}

/** What the opponent does about it: the move, or at least the piece */
function namesAnswer(text: string, { moves: [, answer] }: Line): boolean {
  if (!answer) return true;
  const letter = /^[KQRBN]/.exec(answer.san)?.[0].toLowerCase() as keyof typeof PIECE | undefined;
  return text.includes(answer.san) || new RegExp(`\\b${answer.san.startsWith('O') ? 'castl' : PIECE[letter ?? 'p']}`, 'i').test(text);
}
