import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { chanceToWin, describeMove, fromMoves } from '../src/chess';
import type { Color, Evaluation, Explanation, MomentFacts } from '../src/contract';

/** What the website reads from the files that scripts/kings has made */
interface King {
  id: string;
  who?: string;
  about?: string;
  goal?: number;
  game: { id: string; side: Color; moves: string[]; result: string };
  point: { ply: number; kind: string; chanceBefore: number; chanceAfter: number; best: Evaluation; facts?: MomentFacts; words?: Explanation };
}
interface Reader {
  firstKing(): King;
  kingOfTheDay(day: string): Promise<King>;
  famousKings(): Promise<King[]>;
}

const WEB = join(__dirname, '../../web');
const DAILY = join(WEB, 'public/kings/daily.json');
const FIRST_DAY = Date.UTC(2026, 11, 27), DAY = 24 * 60 * 60 * 1000;
const dayOf = (index: number) => new Date(FIRST_DAY + index * DAY).toISOString().slice(0, 10);

// The website compiles with other options, so TypeScript must not follow this import.
const reader = require(join(WEB, 'src/app/kings/ours.ts')) as Reader;
const network = globalThis.fetch;
before(() => {
  globalThis.fetch = async (path) => new Response(readFileSync(join(WEB, 'public', String(path))));
});
after(() => {
  globalThis.fetch = network;
});

const readDaily = (): Promise<King[]> => {
  const { length } = JSON.parse(readFileSync(DAILY, 'utf8')) as unknown[];
  return Promise.all(Array.from({ length }, (_, index) => reader.kingOfTheDay(dayOf(index))));
};

/** Longer sentences are cut on a small phone. */
const LONGEST = { who: 34, about: 105 };

/** Everything that is true for every king of ours */
function checkKing({ id, who = '', about = '', goal, game, point }: King, least: number): void {
  const { ply, best, facts, words, chanceBefore, chanceAfter } = point;
  const move = fromMoves(game.moves).moves[ply - 1];
  assert.ok(move, `${id}: the slip is a move of the game`);
  assert.equal(move.color, game.side, `${id}: the side that lost makes the slip`);
  assert.equal(game.result, 'lost');

  assert.ok(chanceBefore >= least, `${id}: ${chanceBefore} before the slip`);
  assert.ok(chanceBefore - chanceAfter >= 15, `${id}: the slip costs a lot`);
  assert.equal(chanceBefore, chanceToWin(best.score, game.side));
  assert.ok(best.line[0] && best.line[0] !== move.uci, `${id}: there is a better move`);

  assert.ok(facts && words, `${id}: the code can say what happened`);
  assert.equal(facts.move.san, move.san);
  const texts = [words.title, words.hint, words.problem, words.better, words.remember, about];
  for (const text of texts) assert.match(text, /\S/, `${id}: every text says something`);
  assert.doesNotMatch(texts.join(' '), /undefined|NaN|\[object/);

  const solution = describeMove(move.before, best.line[0]).san.replace(/[+#]$/, '');
  assert.ok(!about.includes(solution), `${id}: "${about}" does not give ${solution} away`);
  assert.match(about, /^[A-Z].*\.$/);
  assert.doesNotMatch(about, /[!;—]/);
  assert.ok(who.length <= LONGEST.who && about.length <= LONGEST.about, `${id}: ${who.length} and ${about.length} characters`);
  assert.ok(goal === undefined || (goal >= 1 && goal <= 6), `${id}: ${goal} moves`);
}

describe('the kings of ours', () => {
  test('begin with one that a single move wins back', () => {
    const king = reader.firstKing();
    checkKing(king, 75);
    assert.equal(king.goal, 1);
  });

  test('have one for every day, and each of them was winning', async () => {
    const kings = await readDaily();
    for (const king of kings) checkKing(king, 75);
    assert.equal(new Set(kings.map(({ id }) => id)).size, kings.length, 'no king comes twice');
    assert.equal(new Set(kings.map(({ about }) => about)).size, kings.length, 'every king has words of its own');
    assert.equal(kings.length % 7, 0, 'after the last king the list begins again, and Mondays stay easy');
  });

  test('have some from famous games that could at least be saved', async () => {
    const kings = await reader.famousKings();
    assert.ok(kings.length >= 5);
    for (const king of kings) {
      checkKing(king, 40);
      assert.match(king.who ?? '', /\d/, `${king.id}: a famous game has names and a year`);
    }
  });

  test('are small enough for a phone', () => assert.ok(statSync(DAILY).size < 200_000));
});
