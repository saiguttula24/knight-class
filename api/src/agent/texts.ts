import type { Color, Explanation, Lesson } from '../contract';
import { explainWithoutAi, summarizeWithoutAi } from '../chess';
import { checkText, givesAway, isIdle, type Checked } from './check';
import { findNeeds, type Need, type Needs } from './needs';
import { createScene, type Scene, type Seen } from './scene';
import { pickInstructive } from './study';
import { explainTerms } from './terms';
import { dropSentences, isRepeated, plural, splitSentences, tellAsPossible, tidy } from './text';
import type { LessonDraft, Part } from './tools';

// The texts of a lesson while the AI and the code work on them: what is there, what is wrong with it, and what comes out in the end.
// The AI writes the hint, the problem and the better move. The title, the rule to remember and the summary always come from the code.

const MOST_SENTENCES = 4;
/** These two are worth a second try. For a hint, the code has a good one. */
const EXPLAINED = ['problem', 'better'] as const;
type Explained = (typeof EXPLAINED)[number];

interface MomentTexts {
  moment: Seen;
  scene: Scene;
  /** What the code writes about this moment */
  own: Explanation;
  needs: Needs;
  /** What the AI has written. Empty until it comes. */
  written: Record<Part, Checked[]>;
}

export interface LessonTexts {
  moments: MomentTexts[];
  own: { summary: string; practice: string };
}

export const createTexts = (moments: Seen[], side: Color): LessonTexts => ({
  moments: moments.map((moment, index) => ({
    moment, scene: createScene(side, [moment]), own: explainWithoutAi(moment.facts, index), needs: findNeeds(moment.facts, index), written: { hint: [], problem: [], better: [] },
  })),
  own: summarizeWithoutAi(moments.map(({ facts }) => facts), side),
});

const isWrong = ({ problems }: Checked) => problems.length > 0;
const join = (sentences: Checked[]) => sentences.map(({ text }) => text).join(' ');

/** What `problem` or `better` leaves out. The idea may stand in either of them. */
function findMissing({ idea, ...needs }: Needs, part: Explained, texts: Record<Explained, string>): Need[] {
  const missing = needs[part].filter(({ isMet }) => !isMet(texts[part]));
  return idea?.part === part && !idea.isMet(`${texts.problem} ${texts.better}`) ? [...missing, idea] : missing;
}

const findMissingNow = ({ needs, written }: MomentTexts, part: Explained) => findMissing(needs, part, { problem: join(written.problem), better: join(written.better) });
const isOpen = (texts: MomentTexts, part: Explained) => texts.written[part].length === 0 || texts.written[part].some(isWrong) || findMissingNow(texts, part).length > 0;

/** Puts new texts where nothing or something wrong stands. Returns how many sentences came. */
export function fillTexts({ moments }: LessonTexts, draft: LessonDraft): number {
  let count = 0;
  for (const [index, texts] of moments.entries()) {
    const { moment: { facts }, scene, written } = texts, sent = draft.moments.find(({ moment }) => moment === index + 1);
    const open: Part[] = [...(written.hint.length === 0 ? ['hint' as const] : []), ...EXPLAINED.filter((part) => isOpen(texts, part))];
    for (const part of open) {
      if (!sent?.[part]) continue;
      const about = (part === 'better' ? facts.better.moves[0] : facts.move)?.san;
      const text = tidy(sent[part], scene);
      const sentences = checkText(part === 'hint' ? text : tellAsPossible(text), scene, part, about).filter((sentence) => part === 'hint' || isWrong(sentence) || !isIdle(sentence.text, scene, part));
      count += sentences.length;
      if (written[part].length === 0 || sentences.filter(isWrong).length <= written[part].filter(isWrong).length) written[part] = sentences;
    }
  }
  return count;
}

/** What the AI has to write again, with the reasons, and how the visitor hears about it. Undefined if everything is fine. */
export function findCorrections({ moments }: LessonTexts): { request: string; step: string } | undefined {
  const wrong = moments.flatMap(({ written }) => EXPLAINED.flatMap((part) => written[part].filter(isWrong))).length;
  const lines = moments.flatMap((texts, index) => EXPLAINED.filter((part) => isOpen(texts, part)).flatMap((part) => {
    const name = `- moment ${index + 1}, ${part}:`, sentences = texts.written[part];
    if (sentences.length === 0) return [`${name} missing. ${texts.needs.notes[part]}`];
    return [...sentences.filter(isWrong).map(({ text, problems }) => `${name} "${text}" ${problems.join(' ')}`), ...findMissingNow(texts, part).map(({ request }) => `${name} ${request}`)];
  }));
  return lines.length === 0 ? undefined : {
    request: ['Everything else is saved. Only these texts are not accepted:', ...lines, 'Call write_lesson once more with new texts for only these.'].join('\n'),
    step: wrong > 0 ? `Sending ${plural(wrong, 'sentence')} back for a correction` : 'Asking for what is missing',
  };
}

type Finished = Pick<Lesson, 'summary' | 'practice' | 'removed'> & { explanations: Explanation[]; isByCoach: boolean };

/** The words of the AI without the wrong sentences. What is missing after that comes from the code. */
export function finishTexts({ moments, own }: LessonTexts): Finished {
  const said: string[] = [], removed: Lesson['removed'] = [], known = new Set<string>();
  const settle = (sentences: Checked[]): string => {
    const wrong = sentences.filter(isWrong);
    removed.push(...wrong.map(({ text, problems }) => ({ text, reason: problems.join(' ') })));
    const kept = dropSentences(sentences.map(({ text }) => text), (text) => wrong.some((sentence) => sentence.text === text))
      .filter((text) => !said.some((earlier) => isRepeated(text, earlier))).slice(0, MOST_SENTENCES);
    said.push(...kept);
    return kept.join(' ');
  };

  const explanations = moments.map(({ moment, scene, own: code, needs, written }): Explanation => {
    const [hint, problem, better] = [written.hint, written.problem, written.better].map(settle) as [string, string, string], tried = pickInstructive(moment);
    const flaw = !hint ? undefined : givesAway(hint, moment.facts, scene) ? 'This gives the better move away.' : hint.includes('?') ? undefined : 'This is not a question.';
    if (flaw) removed.push({ text: hint, reason: flaw });
    // A question of the AI above an explanation of the code would not fit.
    if (!problem && !better) return { ...code, tried };

    const chosen = { problem: problem || code.problem, better: better || code.better };
    // The name of the better move comes first, everything else behind the words of the coach, unless they say it already.
    const complete = (part: Explained) => findMissing(needs, part, chosen).reduce((text, need) => {
      const told = [...said, ...splitSentences(text)], added = splitSentences(need.sentence(text)).filter((sentence) => !told.some((earlier) => isRepeated(sentence, earlier)));
      said.push(...added);
      return (need === needs.better[0] ? [...added, text] : [text, ...added]).join(' ');
    }, chosen[part]);
    return {
      ...code, tried, by: 'coach', hint: hint && !flaw ? hint : code.hint,
      problem: explainTerms(complete('problem'), known), better: explainTerms(complete('better'), known),
    };
  });
  return { explanations, ...own, removed, isByCoach: explanations.some(({ by }) => by === 'coach') };
}
