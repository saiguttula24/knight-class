// Writes what the examples need: an evaluation for every position and a lesson written by the code.
//
//   npx tsx scripts/record.ts                     all lessons again with the saved evaluations, after a change in src/chess
//   npx tsx scripts/record.ts opera-1858          only this one
//   npx tsx scripts/record.ts --search            asks the engine again as well, about five minutes for all four
//
// It replaces the lessons of the AI. `npm run evals -- --all --save` writes new ones.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { teachWithoutAi } from '../src/agent/lesson';
import { chanceToWin, findFacts, judge, pickMoments, readGame, withHindsight } from '../src/chess';
import type { Color, Evaluation, Example, Game, Moment } from '../src/contract';
import { createEngine, type Engine } from '../src/engine';
import { getExample, type Recording } from '../src/recorded';
import { games } from '../src/recorded/games';

/** Deeper than the server looks, because there is time */
const DEPTH = 18;
const LONGEST_SEARCH = 60 * 1000;
/** Where history knows better than a threshold: 9… b5 and 10… cxb5 open the way to Black's king. 7… h6 allows the famous 8. Nxe6, and 11… b5 opens lines for White. */
const CHOSEN: Record<string, number[]> = { 'opera-1858': [12, 18, 20], 'deep-blue-1997': [14, 22] };

export function saveRecording(id: string, { evaluations, lesson }: Recording): void {
  const rows = evaluations.map((evaluation) => `    ${JSON.stringify(evaluation)}`).join(',\n');
  writeFileSync(join(__dirname, '../src/recorded', `${id}.json`), `{\n  "evaluations": [\n${rows}\n  ],\n  "lesson": ${JSON.stringify(lesson, null, 2).replace(/\n/g, '\n  ')}\n}\n`);
}

function createMoment(evaluations: Evaluation[], ply: number, side: Color): Moment {
  const before = evaluations[ply - 1]!, after = evaluations[ply]!;
  return { ply, mark: judge(before, after, side) ?? '?!', chanceBefore: chanceToWin(before.score, side), chanceAfter: chanceToWin(after.score, side) };
}

async function evaluate({ moves }: Game, engine: Engine): Promise<Evaluation[]> {
  const evaluations: Evaluation[] = [];
  for (const fen of [moves[0]!.before, ...moves.map(({ after }) => after)]) evaluations.push(await engine.evaluate(fen, { depth: DEPTH }));
  return evaluations;
}

async function record({ id, title, pgn, side }: Example, engine: Engine, isSearching: boolean): Promise<void> {
  const game = readGame(pgn), saved = getExample(id)?.evaluations;
  const evaluations = saved && !isSearching ? saved : withHindsight(game, await evaluate(game, engine));
  const moments = CHOSEN[id]?.map((ply) => createMoment(evaluations, ply, side)) ?? pickMoments(game, evaluations, side);
  const facts = moments.map((moment) => findFacts(game, moment, evaluations[moment.ply]!, evaluations[moment.ply - 1]!));
  console.log(`${title}: ${evaluations.map(({ score }) => Math.round(chanceToWin(score, side))).join(' ')}`);
  for (const { move, mark, chanceBefore, chanceAfter, better } of facts) console.log(`  ${move.san}${mark} ${Math.round(chanceBefore)} to ${Math.round(chanceAfter)}, better ${better.moves[0]?.san}`);
  saveRecording(id, { evaluations, lesson: teachWithoutAi(facts, side) });
}

async function run(): Promise<void> {
  const options = process.argv.slice(2), wanted = options.filter((option) => !option.startsWith('--')), engine = createEngine({ longest: LONGEST_SEARCH });
  try {
    for (const game of games) if (wanted.length === 0 || wanted.includes(game.id)) await record(game, engine, options.includes('--search'));
  } finally {
    engine.close();
  }
}

if (require.main === module) void run();
