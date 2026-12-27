import { explainWithoutAi } from '../chess';
import type { Idea, MomentFacts } from '../contract';
import { topicOf, viewOf, type View } from '../chess/lesson/topic';
import { splitSentences } from './text';

// What a lesson about a moment has to say, whoever writes it. The AI gets it as a task, and the code adds what is still missing.

/** Something that a text about a moment must not leave out */
export interface Need {
  isMet: (text: string) => boolean;
  /** What the AI reads if it left it out */
  request: string;
  /** What the code writes behind the text if the AI leaves it out again */
  sentence: (text: string) => string;
}

export interface Needs {
  /** The reasons that the code knows, as notes for the teacher */
  notes: Record<'hint' | 'problem' | 'better', string>;
  problem: Need[];
  better: Need[];
  /** The idea with a name in the line that decides. One of the two texts has to name it. */
  idea?: Need & { part: 'problem' | 'better' };
}

const NAMES: Partial<Record<Idea, RegExp>> = {
  fork: /\bfork/i, pin: /\bpin(?:s|ned|ning)?\b/i, skewer: /\bskewer/i, 'discovered-attack': /\bdiscovered\b/i, 'double-check': /\bdouble check\b/i, 'trapped-piece': /\btrapped\b/i,
};
const MISSED = /\bmiss(?:es|ed|ing)?\b|\bchances?\b|\boverlook|\bcould have\b|\bopportunity\b/i;

/** `index` is the place of the moment in the lesson: the code uses other words for each. */
export function findNeeds(facts: MomentFacts, index = 0): Needs {
  const view = viewOf(facts), topic = topicOf(view), { enemy, played, better } = view, own = explainWithoutAi(facts, index);
  const isMissed = topic === 'missed-win' || topic === 'missed-mate', isLost = !isMissed && (played.mateBy === enemy || played.result?.winner === enemy);
  const best = facts.better.moves[0]?.san, reason = best ? withoutOpening(own.better, best) : own.better;
  const found = isMissed || isLost ? (isMissed ? better : played).ideas.find(({ idea }) => NAMES[idea]) : undefined;
  const idea = found && {
    part: isMissed ? 'better' as const : 'problem' as const, isMet: (text: string) => NAMES[found.idea]!.test(text), request: `The name of the idea is missing: ${found.text}`, sentence: () => found.text,
  };
  const chance = isMissed ? describeChance(view) : undefined;
  const notes = { hint: own.hint, problem: chance ? `Nothing was lost, but a chance was missed: ${chance}. ${own.problem}` : own.problem, better: reason };
  if (idea && !idea.isMet(`${notes.problem} ${notes.better}`)) notes[idea.part] += ` ${found.text}`;
  return {
    notes, idea,
    problem: chance ? [{ isMet: (text) => MISSED.test(text), request: `This does not say that a chance was missed: ${chance}.`, sentence: () => `This misses a chance: ${chance}.` }]
      : isLost ? [describeCost(view)] : [],
    better: best ? [
      { isMet: (text) => text.includes(best), request: `This does not name the better move, ${best}.`, sentence: () => `Better is ${best}.` },
      { isMet: (text) => givesReason(text, reason), request: `This does not say why ${best} is good: ${reason}`, sentence: (text) => (onlyNamesMoves(text) ? reason : reason.replace(/^It /, `${best} `)) },
    ] : [],
  };
}

/** 'Ne7+ was better.' */
const withoutOpening = (text: string, best: string) => splitSentences(text).filter((sentence, index) => index > 0 || !sentence.startsWith(best)).join(' ');

const NAMES_ONLY = /\b(?:[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?|O-O(?:-O)?|\d+)(?!\w)|\b(?:better|best|instead|here|right|correct|should|have|play(?:ed)?|move[sd]?|moving|goes|go|bring|put|to|on|with|is|was|the|an?|your|you|it|would|be|and|then|king|queen|rook|bishop|knight|pawn|piece)\b|[^a-z]/gi;
/** 'Play 9… Na6. Move the knight to a6.' says what to do, but not why. */
const onlyNamesMoves = (text: string) => text.replace(NAMES_ONLY, '').length === 0;

const REASONS = [
  /\b(?:protect|defen[dcs]|guard|cover)/i, /\b(?:attack|threat|hit)/i, /\bcheck(?!mate)/i, /\bmate|checkmate/i, /\b(?:trad|exchang)/i, /\bcastl/i, /\bsafe/i, /\b(?:take|took|win|won)/i, /\b(?:center|middle)\b/i,
  /\b(?:new piece|into the game|develop|brings? out|comes? out|join)/i,
];

export const namesReason = (text: string): boolean => [...REASONS, ...Object.values(NAMES)].some((words) => words.test(text));

/** 'You are worse', 'the game is about equal' */
export const SAYS_STANDING = /\b(?:you|white|black|the (?:game|position)) (?:are|is|was|were|stands?|stays?) (?:\w+ ){0,3}?(?:winning|better|worse|equal|losing|ahead|behind)\b/i;

/** Whether an answer names no move, no reason and does not say who is better */
export const saysLittle = (text: string): boolean =>
  !SAYS_STANDING.test(text) && !namesReason(text) && !/\b(?:[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8]|O-O)/.test(text);

/** If the code knows a reason, the text has to be about the same square or the same kind of reason. */
function givesReason(text: string, reason: string): boolean {
  if (onlyNamesMoves(text)) return false;
  const [first = ''] = splitSentences(reason), kinds = REASONS.filter((kind) => kind.test(first)), squares = first.match(/\b[a-h][1-8]\b/g) ?? [];
  return (kinds.length === 0 && squares.length === 0) || kinds.some((kind) => kind.test(text)) || squares.some((square) => text.includes(square));
}

/** 'you could win a queen for a knight' */
function describeChance({ better: { result } }: View): string {
  if (!result) return 'you could force checkmate';
  const gain = [result.newQueen && `get a new ${result.newQueen}`, result.won && `win ${result.won}`].filter(Boolean).join(' and ');
  return `you could ${gain}${result.paid ? ` for ${result.paid}` : ''}`;
}

function describeCost({ facts, played: { result, mateBy }, enemy }: View): Need {
  if (mateBy === enemy || !result) return { isMet: (text) => /mate/i.test(text), request: 'This does not say that it ends in checkmate.', sentence: () => 'The checkmate cannot be stopped any more.' };
  const pieces = result.won.match(/pawn|knight|bishop|rook|queen/g) ?? ['queen'];
  return {
    isMet: (text) => /\bmaterial\b/i.test(text) || pieces.some((piece) => text.toLowerCase().includes(piece)),
    request: `This does not say what the move costs: ${facts.played.material}`,
    sentence: () => (result.newQueen ? facts.played.material ?? '' : `You lose ${result.won}${result.paid ? ` and get only ${result.paid} for it` : ''}.`),
  };
}
