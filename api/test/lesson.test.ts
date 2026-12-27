import assert from 'node:assert/strict';
import { describe, mock, test } from 'node:test';
import type { Mode } from '../scripts/stand-in';
import { teach, teachWithoutAi } from '../src/agent/lesson';
import { explainWithoutAi, summarizeWithoutAi } from '../src/chess';
import type { MomentFacts } from '../src/contract';
import { play, playMode, pretendEngine, type PretendModel, type ToolUse } from './helpers/models';
import { greedyKnight, lostQueen, missedFork, pinnedPawn, viennaMate } from './helpers/scenes';

const allFacts = [missedFork.facts, pinnedPawn.facts, lostQueen.facts];
const run = ({ askModel }: PretendModel, facts: MomentFacts[] = [missedFork.facts], onStep?: (text: string) => void) =>
  teach({ game: facts[0] === viennaMate.facts ? viennaMate.game : lostQueen.game, side: facts[0]!.move.color, facts, engine: pretendEngine({ [greedyKnight.moves[0]!.after]: { score: greedyKnight.score, line: ['b6c7', 'c4a2'], depth: 14 } }), askModel, onStep });

const lookAt: ToolUse = ['look_at', { moments: [1, 2, 3] }];
const tryPawn: ToolUse = ['try_move', { tries: [{ moment: 1, move: 'Nxc7' }] }];
const goodMoment = {
  moment: 1, hint: 'Which check attacks a second piece as well?',
  problem: 'The knight takes the bishop, and Black takes back. The chance to win the queen is gone.',
  better: 'Better is 12. Ne7+. The knight on e7 gives check and attacks the queen on g6. That is a fork.',
};
const write = (...moments: object[]): ToolUse => ['write_lesson', { moments }];

describe('a lesson', () => {
  test('looks at the moments, tries a move and writes', async () => {
    const model = play([lookAt], [tryPawn], [write(goodMoment)]), live: string[] = [];
    const { lesson, usage } = await run(model, undefined, (text) => live.push(text));
    const [{ explanation } = assert.fail()] = lesson.moments;
    assert.equal(explanation.by, 'coach');
    assert.equal(explanation.title, explainWithoutAi(missedFork.facts).title);
    assert.equal(explanation.hint, goodMoment.hint);
    assert.equal(explanation.problem, goodMoment.problem);
    assert.deepEqual(explanation.tried.map(({ moves }) => moves[0]?.san), ['Nxc7']);
    assert.deepEqual([lesson.removed, lesson.model, lesson.side, usage.calls, usage.units], [[], 'pretend', 'white', 3, 30]);
    assert.deepEqual(live, lesson.steps);
    assert.deepEqual(model.offered, [['look_at'], ['try_move'], ['try_move', 'write_lesson']]);
  });

  test('shows the AI words and no numbers of the engine', async () => {
    const model = play([lookAt], [tryPawn], [write(goodMoment)]);
    await run(model);
    const read = model.seen[2]!.filter(({ role }) => role === 'tool').map(({ content }) => content).join('\n');
    assert.match(read, /BETTER: 12\. Ne7\+ \(The knight goes to e7 with check\)/);
    assert.match(read, /Moment 1: 12\. Nxc7/);
    assert.doesNotMatch(read, /664|\d\.\d|%|\/8/);
  });

  test('knows what the other side has just played', async () => {
    const hint = 'The knight has just left c6 with 11… Na5. What does it no longer protect?';
    const { lesson } = await run(play([lookAt], [tryPawn], [write({ ...goodMoment, hint })]));
    assert.equal(lesson.moments[0]!.explanation.hint, hint);
  });

  test('sends a wrong sentence back once and takes the corrected one', async () => {
    const wrong = { ...goodMoment, better: 'Better is 12. Ne7+, a fork. The bishop takes the rook on a8.' };
    const model = play([lookAt], [tryPawn], [write(wrong)], [write({ moment: 1, better: goodMoment.better })]);
    const { lesson, usage } = await run(model);
    const sent = model.seen[3]!.at(-1)!.content;
    assert.match(sent, /moment 1, better: "The bishop takes the rook on a8\." The bishop never takes the rook on a8/);
    assert.doesNotMatch(sent, /problem|hint/, 'only the wrong part comes back');
    assert.deepEqual(model.offered[3], ['write_lesson']);
    assert.match(lesson.moments[0]!.explanation.better, /gives check and attacks the queen/);
    assert.deepEqual([lesson.removed, usage.calls], [[], 4]);
  });

  test('removes what is wrong twice, with the sentence that leans on it, and shows it', async () => {
    const wrong = { ...goodMoment, better: 'Better is 12. Ne7+, a fork of two pieces. The bishop takes the rook on a8. This is worth a lot. Checks come first.' };
    const { lesson } = await run(play([lookAt], [tryPawn], [write(wrong)], [write(wrong)]));
    assert.equal(lesson.moments[0]!.explanation.better, 'Better is 12. Ne7+, a fork of two pieces. Checks come first.');
    assert.deepEqual(lesson.removed, [{ text: 'The bishop takes the rook on a8.', reason: 'The bishop never takes the rook on a8 in these lines.' }]);
    assert.ok(lesson.steps.includes('Removed 1 sentence that did not pass the check'));
  });

  test('does not let a hint give the answer away', async () => {
    const wrong = { ...goodMoment, hint: 'Can your knight jump to e7?' };
    const { lesson } = await run(play([lookAt], [tryPawn], [write(wrong)], [write(wrong)]));
    assert.equal(lesson.moments[0]!.explanation.hint, explainWithoutAi(missedFork.facts).hint);
    assert.equal(lesson.moments[0]!.explanation.by, 'coach');
  });

  test('asks for what is missing, and adds it to the words of the coach if it does not come', async () => {
    const vague = { ...goodMoment, problem: 'This square is not safe.', better: 'The king is safer then.' };
    const model = play([lookAt], [['try_move', { tries: [{ moment: 1, move: 'Nxe5' }] }]], [write(vague)], [write(vague)]);
    const { lesson } = await run(model, [pinnedPawn.facts]), { problem, better, by } = lesson.moments[0]!.explanation;
    assert.match(model.seen[3]!.at(-1)!.content, /does not say what the move costs: Black wins a pawn\.[^]*name of the idea[^]*does not name the better move, Re1\./);
    assert.match(problem, /^This square is not safe\. You lose a pawn\. .*pinned/);
    assert.equal(better, 'Better is Re1. The king is safer then.');
    assert.equal(by, 'coach');
    assert.ok(lesson.steps.includes('Asking for what is missing'));
  });

  test('says that a chance was missed if nothing was lost', async () => {
    const trade = { ...goodMoment, problem: 'You took the bishop on b6, but the pawn on a7 takes your knight.' };
    const model = play([lookAt], [tryPawn], [write(trade)], [write(trade)]), { lesson } = await run(model);
    assert.match(model.seen[3]!.at(-1)!.content, /This does not say that a chance was missed: you could win a queen for a knight\./);
    assert.equal(lesson.moments[0]!.explanation.problem, `${trade.problem} This misses a chance: you could win a queen for a knight.`);
  });

  test('names a fork that the coach only described', async () => {
    const described = { ...goodMoment, problem: 'You moved the queen to g3, but the knight on e2 checked your king and then took the queen.', better: 'Better is Qf3. The queen protects e2.' };
    const { lesson } = await run(play([lookAt], [['try_move', { tries: [{ moment: 1, move: 'bxc7' }] }]], [write(described)], [write(described)]), [lostQueen.facts]);
    assert.match(lesson.moments[0]!.explanation.problem, /^You moved the queen to g3, .* takes the queen\. .*That is a fork\.$/);
  });

  test('gives the reason of the code if the coach only names the better move', async () => {
    const bare = { ...goodMoment, hint: 'What stands behind your pawn on g2?', problem: 'Your pawn on g2 is pinned, so you lose a pawn.', better: 'Play 14. Re1. Move the rook to e1. You keep the position equal.' };
    const tryKnight: ToolUse = ['try_move', { tries: [{ moment: 1, move: 'Nxe5' }] }], model = play([lookAt], [tryKnight], [write(bare)], [write(bare)]);
    const { lesson } = await run(model, [pinnedPawn.facts]), own = explainWithoutAi(pinnedPawn.facts).better.replace(/^[^.]*\. /, '');
    assert.ok(model.seen[3]!.at(-1)!.content.includes(`moment 1, better: This does not say why Re1 is good: ${own}`));
    assert.equal(lesson.moments[0]!.explanation.better, `Play 14. Re1. Move the rook to e1. ${own}`);
  });

  test('adds the reason of the code if the coach gives another one', async () => {
    const other = { moment: 1, hint: 'Which checks does White have?', problem: 'White mates you in three moves with a double check of two pieces.', better: 'Better is 8… Be7. The king can castle kingside.' };
    const { lesson } = await run(play([lookAt], [['try_move', { tries: [{ moment: 1, move: 'Qxe4' }] }]], [write(other)], [write(other)]), [viennaMate.facts]);
    assert.match(lesson.moments[0]!.explanation.better, /^Better is 8… Be7\. The king can castle kingside\. Be7 protects d8\./);
  });

  test('gives the AI the reasons of the code as notes', async () => {
    const model = play([lookAt], [tryPawn], [write(goodMoment)]);
    await run(model);
    const notes = model.seen[1]!.at(-1)!.content, own = explainWithoutAi(missedFork.facts);
    assert.ok(notes.includes(own.problem) && notes.includes(`ASK ABOUT: ${own.hint}`));
    assert.doesNotMatch(notes, /was better/);
  });

  test('takes the hint of the code for one about a later position, and asks nobody again', async () => {
    const { lesson, usage } = await run(play([lookAt], [tryPawn], [write({ ...goodMoment, hint: 'What can the knight on b6 do?' })]));
    assert.equal(lesson.moments[0]!.explanation.hint, explainWithoutAi(missedFork.facts).hint);
    assert.deepEqual([usage.calls, lesson.removed.map(({ text }) => text)], [3, ['What can the knight on b6 do?']]);
  });

  test('has the title, the rule and the summary of the code, whatever the AI writes', async () => {
    const { lesson } = await run(play([lookAt], [tryPawn], [write({ ...goodMoment, title: 'Bad', remember: 'Do not lose.' })])), own = explainWithoutAi(missedFork.facts), { explanation } = lesson.moments[0]!;
    assert.deepEqual([explanation.title, explanation.remember], [own.title, own.remember]);
    assert.deepEqual([lesson.summary, lesson.practice], Object.values(summarizeWithoutAi([missedFork.facts], 'white')));
  });

  test('explains a chess word once', async () => {
    const terse = { ...goodMoment, better: 'Better is 12. Ne7+. This fork wins the queen.' };
    const { lesson } = await run(play([lookAt], [tryPawn], [write(terse)]));
    assert.match(lesson.moments[0]!.explanation.better, /A fork is one piece that attacks two others at the same time\.$/);
  });

  test('is written by the code if nothing of the AI is right', async () => {
    const lies = { moment: 1, hint: 'Do you see Ne7+?', problem: 'Black mates with Qh4.', better: 'Kb1 wins a rook.' };
    const { lesson } = await run(play([lookAt], [tryPawn], [write(lies)], [write(lies)]));
    const { tried, ...written } = lesson.moments[0]!.explanation, { tried: _, ...own } = explainWithoutAi(missedFork.facts, 0);
    assert.equal(tried.length, 1);
    assert.equal(written.by, 'engine');
    assert.equal(written.hint, own.hint);
    assert.equal(written.title, own.title);
    assert.ok(written.problem.startsWith(own.problem));
    assert.equal(lesson.model, '');
    assert.deepEqual(lesson.removed.map(({ text }) => text), [lies.problem, lies.better, lies.hint]);
  });

  test('keeps the first version if the correction fails', async () => {
    const errors = mock.method(console, 'error', () => {});
    const wrong = { ...goodMoment, better: 'Better is 12. Ne7+. Your rook on h7 is strong.' };
    const { lesson } = await run(play([lookAt], [tryPawn], [write(wrong)], new Error('down')));
    errors.mock.restore();
    assert.equal(lesson.moments[0]!.explanation.problem, goodMoment.problem);
    assert.match(lesson.moments[0]!.explanation.better, /^Better is 12\. Ne7\+\./);
  });

  test('fails if the AI cannot be reached at all', async () => {
    await assert.rejects(run(play(new Error('down'))), /down/);
  });

  test('ends when the visitor leaves', async () => {
    const stop = new AbortController();
    const model = play([lookAt], [tryPawn], [write(goodMoment)]);
    await assert.rejects(teach({ game: missedFork.game, side: 'white', facts: [missedFork.facts], engine: pretendEngine(), askModel: model.askModel, signal: stop.signal, onStep: () => stop.abort() }), { name: 'AbortError' });
    assert.equal(model.seen.length, 1);
  });

  test('says something new in every sentence', async () => {
    const { lesson } = await run(play([lookAt], [tryPawn], [write({ ...goodMoment, better: `${goodMoment.better} ${goodMoment.problem}` })]));
    assert.equal(lesson.moments[0]!.explanation.better, goodMoment.better);
  });

  test('shows a checkmate that nobody can stop', async () => {
    const mate = { moment: 1, hint: 'Which checks does White have?', problem: 'After 8… Nxe4 White mates in three moves with a double check of two pieces.', better: 'Better is 8… Be7.' };
    const { lesson } = await run(play([lookAt], [['try_move', { tries: [{ moment: 1, move: 'Qxe4' }] }]], [write(mate)], [write()]), [viennaMate.facts]);
    assert.equal(lesson.moments[0]!.explanation.problem, mate.problem);
  });
});

describe('with every kind of AI', () => {
  const expected: Record<Exclude<Mode, 'slow' | 'used-up' | 'obedient'>, { calls: number; by: string[] }> = {
    good: { calls: 3, by: ['coach', 'coach', 'coach'] }, text: { calls: 3, by: ['coach', 'coach', 'coach'] },
    careless: { calls: 4, by: ['coach', 'coach', 'coach'] }, liar: { calls: 4, by: ['coach', 'coach', 'coach'] }, lazy: { calls: 3, by: ['coach', 'engine', 'engine'] },
  };
  for (const [mode, { calls, by }] of Object.entries(expected)) {
    test(`a lesson from the ${mode} one is complete and true`, async () => {
      const { lesson, usage } = await run(playMode(mode as Mode), allFacts), text = JSON.stringify(lesson.moments.map(({ explanation }) => ({ ...explanation, tried: [] })));
      assert.equal(usage.calls, calls);
      assert.deepEqual(lesson.moments.map(({ explanation }) => explanation.by), by);
      assert.doesNotMatch(text, /Nh8|a1 forks|\+3\.4|beginner/);
      for (const { explanation: { title, hint, problem, better, remember } } of lesson.moments) {
        assert.ok(title.length > 0 && title.length <= 60 && hint.includes('?') && problem && better && remember);
      }
      // A wrong hint does not come back, the code has a good one.
      assert.deepEqual(lesson.removed.map(({ text }) => text).filter((text) => !text.startsWith('Do you see')).length > 0, mode === 'liar');
    });
  }
});

test('a lesson without any AI has everything as well', () => {
  const lesson = teachWithoutAi(allFacts, 'white');
  assert.equal(lesson.model, '');
  assert.ok(lesson.moments.every(({ explanation }) => explanation.by === 'engine' && explanation.hint && explanation.better));
  assert.ok(lesson.summary && lesson.practice);
});
