import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { checkText, givesAway, type Field } from '../src/agent/check';
import { createScene, seeMoment } from '../src/agent/scene';
import { chanceToWin, readGame } from '../src/chess';
import { getExample, getExamples } from '../src/recorded';

const examples = getExamples().map(({ id }) => getExample(id)!);

/** The last moves as they stand in books, to notice a typing mistake in the middle of a game */
const ENDS: Record<string, [plies: number, end: string, result: string]> = {
  'knight-forks': [54, 'Nxg3', '0-1'], 'opera-1858': [33, 'Rd8#', '1-0'], 'vienna-1910': [21, 'Bd8#', '1-0'], 'deep-blue-1997': [37, 'c4', '1-0'],
};

for (const { id, title, pgn, side, evaluations, lesson } of examples) {
  describe(title, () => {
    const game = readGame(pgn);

    test('is the whole game', () => assert.deepEqual([game.moves.length, game.moves.at(-1)?.san, game.result], ENDS[id]));

    test('has an evaluation for every position', () => {
      assert.equal(evaluations.length, game.moves.length + 1);
      assert.ok(evaluations.every(({ score, line }) => ('cp' in score || 'mate' in score) && Array.isArray(line)));
    });

    test('has a lesson about moves of this side, with the evaluations of the game', () => {
      assert.ok(lesson.moments.length >= 1 && lesson.moments.length <= 3);
      assert.equal(lesson.side, side);
      for (const { facts, explanation } of lesson.moments) {
        assert.equal(explanation.ply, facts.ply);
        assert.deepEqual(facts.move, game.moves[facts.ply - 1]);
        assert.equal(facts.move.color, side);
        assert.equal(facts.chanceBefore, chanceToWin(evaluations[facts.ply - 1]!.score, side));
        assert.equal(facts.chanceAfter, chanceToWin(evaluations[facts.ply]!.score, side));
      }
    });

    test('says only what the check accepts', () => {
      const moments = lesson.moments.map(({ facts, explanation }) => seeMoment(game, facts, explanation.tried)), problems: string[] = [];
      const check = (text: string, field: Field, scene = createScene(side, moments), about = '') => {
        for (const checked of checkText(text, scene, field, about)) problems.push(...checked.problems.map((problem) => `${checked.text} ${problem}`));
      };
      for (const [index, { explanation, facts }] of lesson.moments.entries()) {
        const scene = createScene(side, [moments[index]!]);
        for (const field of ['hint', 'problem', 'better'] as const) check(explanation[field], field, scene, (field === 'better' ? facts.better.moves[0] : facts.move)?.san);
        check(explanation.title, 'problem', scene);
        if (givesAway(explanation.hint, facts, scene)) problems.push(`${explanation.hint} gives the move away`);
        if (explanation.title.length > 60) problems.push(`${explanation.title} is too long`);
      }
      check(lesson.summary, 'problem');
      assert.deepEqual(problems, []);
    });
  });
}

test('the first lesson begins with a fork that wins the queen', () => {
  const { better, move } = examples[0]!.lesson.moments[0]!.facts;
  assert.deepEqual([move.san, better.moves[0]?.san, better.ideas[0]?.idea], ['Nxb6', 'Ne7+', 'fork']);
  assert.match(better.material ?? '', /^White wins a queen/);
});

test('the lesson about Deep Blue has the famous mistake 7… h6', () => {
  const moment = examples[3]!.lesson.moments[0]!;
  assert.deepEqual([moment.facts.move.san, moment.facts.played.moves[1]?.san], ['h6', 'Nxe6']);
});
