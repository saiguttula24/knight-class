import { randomUUID } from 'node:crypto';
import type { Color, Game, Lesson, MomentFacts } from '../contract';
import { explainWithoutAi, summarizeWithoutAi } from '../chess';
import type { Engine } from '../engine';
import { createConversation, type Usage } from './conversation';
import type { AskModel } from './model';
import { seeMoment, writeMove, type Seen } from './scene';
import { describeMoment, describeOutcome, describeTask, findTempting, MOST_SHOWN, pickInstructive, tryMoves } from './study';
import { list, plural } from './text';
import { createTexts, fillTexts, findCorrections, finishTexts, type LessonTexts } from './texts';
import { LOOK_AT, readLesson, readNumbers, readTries, TRY_MOVE, WRITE_LESSON, type Arguments } from './tools';

// The code knows why a move is good or bad and gives the AI its notes. The AI tries what a pupil would play and says it in the words
// of a teacher. Then the code checks every sentence, sends the wrong ones back once, and writes by itself what is still missing.

/** Usually it takes four. Every call uses some of the free daily amount, so a run that goes nowhere has to end. */
const MAX_CALLS = 6;
/** From this call on, there is only time to write. */
const LAST_TRY = 3;
/** For each moment, because not every try is worth showing */
const MOST_TRIES = 3;

const INSTRUCTIONS = `You are a friendly chess teacher. A pupil who knows the rules but loses pieces shows you a game. You explain the moments that went wrong.

1. look_at all moments in one call. You get the lines of the engine and your own notes: MISTAKE, REASON and ASK ABOUT.
2. For each moment, think of one or two other moves that look natural to a pupil, and try_move all of them in one call.
3. write_lesson. Tell the pupil in your own words what your notes say, friendly and concrete. Always keep the reason: what is attacked, protected, taken or lost. Use the present tense for everything after the pupil's move. It is what can happen, not what happened in the game.

A program compares every sentence with the results of your tools and removes what they do not show:
- Name only moves, pieces and squares from the results. Write moves like Nf3.
- Say fork, pin, trapped or mate only if a result says so.
- Never write numbers or percentages of the engine. Do not guess what the pupil thought or felt.
Write short sentences in everyday words, and call the pupil "you".`;

export interface TeachOptions {
  game: Game;
  side: Color;
  facts: MomentFacts[];
  engine: Engine;
  askModel: AskModel;
  /** Tells the visitor what is happening right now */
  onStep?: (text: string) => void;
  signal?: AbortSignal;
}

export async function teach(options: TeachOptions): Promise<{ lesson: Lesson; usage: Usage }> {
  const { game, side, facts, engine, askModel, onStep, signal } = options;
  const moments = facts.map((known) => seeMoment(game, known)), looked = new Set<Seen>();
  const steps: string[] = [];
  const addStep = (text: string) => {
    steps.push(text);
    onStep?.(text);
  };
  const { ask, usage, getModel } = createConversation(askModel, INSTRUCTIONS, introduce(facts, side), signal);
  let texts: LessonTexts | undefined;

  function lookAt(args: Arguments): string {
    const asked = readNumbers(args).flatMap((number) => moments[number - 1] ?? []);
    const fresh = (asked.length > 0 ? asked : moments).filter((moment) => !looked.has(moment));
    if (fresh.length === 0) return 'You have seen this already, see above.';
    fresh.forEach((moment) => looked.add(moment));
    addStep(`Looking at ${list(fresh.map(({ facts: { move } }) => writeMove(move)))}`);
    return fresh.map((moment) => `MOMENT ${moments.indexOf(moment) + 1}. ${describeMoment(moment, moments.indexOf(moment))}\n${describeTask(moment, moments.indexOf(moment))}`).join('\n\n');
  }

  async function tryAll(args: Arguments): Promise<string> {
    const results: string[] = [], options = { engine, signal, describe: describeOutcome, onTry: (move: string) => addStep(`Trying ${move} with the engine`) };
    for (const { moment: number, move } of readTries(args)) {
      const moment = moments[number - 1];
      const result = !moment ? 'There is no such moment.'
        : moment.tried.length === MOST_TRIES || pickInstructive(moment).length === MOST_SHOWN ? 'Enough tried here.'
          : await tryMoves(moment, move, options);
      results.push(`Moment ${number || '?'}: ${result}`);
    }
    return results.join('\n') || 'Name at least one move.';
  }

  function write(args: Arguments): string {
    const draft = readLesson(args);
    if (draft.moments.length === 0) return 'Not accepted. The lesson is empty.';
    if (looked.size < moments.length) return `Not accepted, because you have not seen these moments:\n${lookAt({})}\nCall write_lesson again and use this.`;
    const isFirst = !texts;
    texts ??= createTexts(moments, side);
    const count = fillTexts(texts, draft);
    addStep(isFirst ? `Checking ${plural(count, 'sentence')} against the lines of the engine` : 'Checking the corrected sentences');
    return findCorrections(texts)?.request ?? 'Accepted.';
  }

  const tools = { look_at: lookAt, try_move: tryAll, write_lesson: write };
  const isTempting = facts.some((known) => findTempting(known).length > 0);
  while (!texts && usage.calls < MAX_CALLS) {
    const hasTried = !isTempting || usage.calls >= LAST_TRY || moments.some(({ tried }) => tried.length > 0);
    const isLate = usage.calls > LAST_TRY;
    await ask(looked.size < moments.length && !isLate ? [LOOK_AT] : !hasTried ? [TRY_MOVE] : isLate ? [WRITE_LESSON] : [TRY_MOVE, WRITE_LESSON], tools);
  }

  const corrections = texts && findCorrections(texts);
  if (corrections && usage.calls < MAX_CALLS) {
    addStep(corrections.step);
    try {
      await ask([WRITE_LESSON], tools);
    } catch (error) {
      if (signal?.aborted) throw error;
      // The first version is good enough without the wrong sentences.
      console.error('The AI could not correct its lesson:', error);
    }
  }

  const { explanations, summary, practice, removed, isByCoach } = finishTexts(texts ?? createTexts(moments, side));
  if (removed.length > 0) addStep(`Removed ${plural(removed.length, 'sentence')} that did not pass the check`);
  if (!isByCoach) addStep('Nothing from the AI passed the check, so the code wrote this lesson');
  return {
    lesson: {
      id: randomUUID(), createdAt: new Date().toISOString(), side,
      moments: facts.map((known, index) => ({ facts: known, explanation: explanations[index]! })),
      summary, practice, steps, removed, model: isByCoach ? getModel() : '',
    },
    usage,
  };
}

/** A complete lesson from the code, for examples that no AI has seen yet */
export function teachWithoutAi(facts: MomentFacts[], side: Color): Lesson {
  return {
    id: randomUUID(), createdAt: new Date().toISOString(), side,
    moments: facts.map((known, index) => ({ facts: known, explanation: explainWithoutAi(known, index) })),
    ...summarizeWithoutAi(facts, side),
    steps: [`Looking at ${list(facts.map(({ move }) => writeMove(move)))}`, 'Writing the lesson with the facts of the engine, without an AI'],
    removed: [], model: '',
  };
}

const introduce = (facts: MomentFacts[], side: Color) => [
  `Your pupil played ${side === 'white' ? 'White' : 'Black'}. ${facts.length === 1 ? 'One moment' : `${facts.length} moments`} went wrong:`,
  ...facts.map(({ move }, index) => `Moment ${index + 1}: ${writeMove(move)}`),
].join('\n');
