// Lets the real AI teach and grades the result. A lesson uses 35 to 80 of the 10,000 free units a day, a question 5 to 25.
//
//   npm run evals                            two lessons and four questions
//   npm run evals -- opera-1858              only the lesson and the questions of this example
//   npm run evals -- --all                   all four lessons and all questions
//   npm run evals -- --all --save            also keeps every lesson without a mistake as the example on the website
//   npm run evals -- --lessons               without the questions, or --questions without the lessons
//   npm run evals -- --single                only the most expensive move of every lesson, like a king that asks for one move
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { teach } from '../src/agent/lesson';
import { createModel, isModelAvailable, type AskModel } from '../src/agent/model';
import { answerQuestion } from '../src/agent/question';
import { getLoss } from '../src/agent/study';
import { readGame } from '../src/chess';
import type { ExampleWithLesson } from '../src/contract';
import { createEngine } from '../src/engine';
import { getExample, getExamples } from '../src/recorded';
import { saveRecording } from '../scripts/record';
import { gradeAnswer, gradeLesson, questions } from './grade';

const options = process.argv.slice(2);
const names = options.filter((option) => !option.startsWith('--')), isAll = options.includes('--all'), isSingle = options.includes('--single');
const unknown = names.filter((name) => !getExample(name));
const lessons = options.includes('--questions') ? [] : isAll ? getExamples().map(({ id }) => id) : names.length > 0 ? names : ['knight-forks', 'opera-1858'];
const asked = options.includes('--lessons') ? [] : isAll ? questions : names.length > 0 ? questions.filter(({ example }) => names.includes(example)) : [0, 2, 3, 4].map((index) => questions[index]!);
const engine = createEngine();
let units = 0, mistakes = 0;

/** Shows what every call to the AI was good for and what it cost */
function createTalkativeModel(): AskModel {
  const askModel = createModel();
  return async (...request) => {
    const start = Date.now(), reply = await askModel(...request);
    units += reply.units;
    console.log(`  > ${reply.toolCalls.map(({ function: { name } }) => name).join(' + ') || 'only text'} (${reply.inputTokens} tokens read, ${reply.units.toFixed(1)} units, ${((Date.now() - start) / 1000).toFixed(1)} s, ${reply.model})`);
    return reply;
  };
}

const onStep = (step: string) => console.log(`  . ${step}`);
const printRemoved = (removed: { text: string; reason: string }[]) => removed.forEach(({ text, reason }) => console.log(`  REMOVED ${text}\n          ${reason}`));

function printGrade(wrong: string[], { calls, units: used }: { calls: number; units: number }, start: number): void {
  mistakes += wrong.length;
  console.log(`  ${wrong.length === 0 ? 'NO MISTAKES' : wrong.map((mistake) => `MISTAKE ${mistake}`).join('\n  ')}`);
  console.log(`  ${calls} calls, ${Math.round(used)} units, ${((Date.now() - start) / 1000).toFixed(1)} s`);
}

function save(name: string, result: object): void {
  mkdirSync(join(__dirname, 'results'), { recursive: true });
  writeFileSync(join(__dirname, 'results', `${name}.json`), `${JSON.stringify(result, null, 2)}\n`);
}

async function runLesson({ id, title, pgn, side, evaluations, lesson: { moments } }: ExampleWithLesson): Promise<void> {
  console.log(`\n=== ${title}`);
  const start = Date.now(), game = readGame(pgn), all = moments.map(({ facts }) => facts);
  const chosen = isSingle ? [...all].sort((a, b) => getLoss(b) - getLoss(a)).slice(0, 1) : all;
  const { lesson, usage } = await teach({ game, side, facts: chosen, engine, askModel: createTalkativeModel(), onStep });
  for (const { facts, explanation: { title: name, hint, problem, better, remember, tried, by } } of lesson.moments) {
    console.log(`\n  ${facts.move.san}${facts.mark} ${name} (${by})\n    ${[hint, problem, better, remember, ...tried.map(({ moves: [move], material = 'checkmate' }) => `What about ${move?.san}? ${material}`)].join('\n    ')}`);
  }
  console.log(`\n  ${lesson.summary}\n  ${lesson.practice}`);
  printRemoved(lesson.removed);
  const wrong = gradeLesson(game, lesson);
  printGrade(wrong, usage, start);
  save(isSingle ? `${id}-single` : id, lesson);
  if (options.includes('--save') && !isSingle && wrong.length === 0) saveRecording(id, { evaluations, lesson });
}

async function runQuestion(index: number): Promise<void> {
  const wanted = asked[index]!, example = getExample(wanted.example)!, facts = example.lesson.moments[wanted.moment]!.facts;
  console.log(`\n=== ${example.title}, ${facts.move.san}: ${wanted.question}`);
  const start = Date.now();
  const { answer, usage } = await answerQuestion({ game: readGame(example.pgn), side: example.side, facts, question: wanted.question, engine, askModel: createTalkativeModel(), onStep });
  console.log(`  ${answer.text}`);
  printGrade(gradeAnswer(wanted, answer), usage, start);
  save(`question-${questions.indexOf(wanted) + 1}`, answer);
}

async function run(): Promise<void> {
  if (unknown.length > 0) throw new Error(`There is no example called ${unknown.join(' or ')}`);
  if (!isModelAvailable()) throw new Error('Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN first, see .env.example');
  // One after the other, so the output can be read and the free model is not asked too much at once
  for (const id of lessons) await runLesson(getExample(id)!);
  for (const index of asked.keys()) await runQuestion(index);
  console.log(`\n${mistakes === 0 ? 'No mistakes' : `${mistakes} mistakes`}, ${Math.round(units)} units`);
  process.exitCode = mistakes === 0 ? 0 : 1;
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => engine.close());
