import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { checkText } from '../src/agent/check';
import { createScene, seeMoment } from '../src/agent/scene';
import { describeMoment, describeStanding, describeTry, findTempting, pickInstructive, studyMove, tryMoves } from '../src/agent/study';
import { describeLine } from '../src/chess';
import type { Evaluation, Line } from '../src/contract';
import type { Engine } from '../src/engine';
import { pretendEngine } from './helpers/models';
import { missedFork, operaPin, pinnedPawn, viennaMate } from './helpers/scenes';

const evaluate = (cp: number, line: string): Evaluation => ({ score: { cp }, line: line.split(' '), depth: 16 });
/** The line that comes out of a try, or undefined if nothing was tried */
const play = async (moves: string, { game, facts } = missedFork) => {
  const moment = seeMoment(game, facts);
  await tryMoves(moment, moves, { engine: pretendEngine(), describe: describeTry, onTry: () => {} });
  return moment.tried[0]?.moves.map(({ san }) => san);
};

describe('studying a move', () => {
  const { game, facts: { move } } = viennaMate;

  /** Likes the move of the game until it looks deep enough */
  const createEngine = (enough: number): Engine & { depths: number[] } => {
    const depths: number[] = [];
    return {
      depths, close() {},
      evaluate: async (fen, { depth }) => {
        depths.push(depth);
        if (fen !== move.before) return { score: { mate: 3 }, line: ['d3d8', 'e8d8', 'd2g5', 'd8e8', 'd1d8'], depth };
        return depth < enough ? evaluate(50, 'f6e4 d3e4') : evaluate(148, 'f8e7 e4f6 e7f6');
      },
    };
  };

  test('looks deeper if the engine would have made the same mistake', async () => {
    const engine = createEngine(18), facts = await studyMove(game, move.ply, engine);
    assert.deepEqual([facts?.better.moves[0]?.san, engine.depths], ['Be7', [16, 16, 18]]);
  });

  test('looks only twice if everything is clear', async () => {
    const engine = createEngine(16);
    await studyMove(game, move.ply, engine);
    assert.deepEqual(engine.depths, [16, 16]);
  });
});

describe('trying moves', () => {
  test('one move, several moves, and a move in words', async () => {
    assert.deepEqual((await play('Nxc7'))?.slice(0, 2), ['Nxc7', 'Bxc7']);
    assert.deepEqual((await play('12. Nxc7 Bxc7 13. Ba2'))?.slice(0, 3), ['Nxc7', 'Bxc7', 'Ba2']);
    assert.equal((await play('knight takes c7'))?.[0], 'Nxc7');
  });
  test('an answer to the move of the game', async () => assert.equal((await play('cxb6'))?.[0], 'cxb6'));
  test('not what is impossible', async () => {
    assert.equal(await play('Nh8'), undefined);
    assert.equal(await play(''), undefined);
  });
});

test('every move is tried only once, and not at all if its line is known already', async () => {
  const moment = seeMoment(missedFork.game, missedFork.facts), names: string[] = [];
  const ask = (moves: string) => tryMoves(moment, moves, { engine: pretendEngine(), describe: describeTry, onTry: (name) => names.push(name) });
  assert.match(await ask('Nxc7'), /^12\. Nxc7 \(The knight takes the pawn on c7\)/);
  for (const known of ['Nxc7', 'Nxb6', 'Ne7+', 'Nxb6 axb6']) assert.match(await ask(known), /see above/);
  await ask('Nxc7 Rb8');
  assert.deepEqual(names, ['12. Nxc7', '12. Nxc7 Rb8']);
});

describe('the tries that a pupil sees', () => {
  const { game, facts } = missedFork, start = facts.move.before;
  const tryLine = (moves: string, cp: number) => describeLine(start, moves.split(' '), 'tried', { cp }, 'white');
  const pick = (...tried: Line[]) => pickInstructive(seeMoment(game, facts, tried)).map(({ moves }) => moves[0]?.san);
  const pawn = tryLine('d5c7 b6c7 c4a2', -507), check = tryLine('d5f6 g6f6 c4d5', -554), center = tryLine('f3e5 d6e5 c4a2', -400);

  test('are two at most', () => assert.deepEqual(pick(pawn, check, center), ['Nxc7', 'Nf6+']));
  test('leave out a move that is as good as the best one', () => assert.deepEqual(pick(tryLine('d5e3 b6e3 f2e3', 660), pawn), ['Nxc7']));
  test('leave out a quiet move, and one that leads to nothing clear', () => assert.deepEqual(pick(tryLine('g1h1 a5c4 d3c4', 60), tryLine('d5b6 a7b6 c4d5', 0)), []));
});

test('tempting moves are captures and checks, but none that only gives away the queen', () => {
  assert.deepEqual(findTempting(missedFork.facts), ['Nxc7', 'Nxe5', 'Nf6+']);
  assert.deepEqual(findTempting(pinnedPawn.facts), ['Nxe5', 'Bxf7+']);
  assert.ok(!findTempting(operaPin.facts).includes('Qxe5'));
});

test('the check accepts every standing that the code can give', () => {
  for (const before of [5, 20, 36, 50, 60, 75, 95]) for (const after of [5, 20, 36, 50, 60, 75, 95]) {
    const { facts } = missedFork, cp = (chance: number) => ({ chance });
    const moved = { ...facts, chanceBefore: before, chanceAfter: after, better: { ...facts.better, ...cp(before) }, played: { ...facts.played, ...cp(after) } };
    const text = describeStanding(moved);
    assert.deepEqual(checkText(text, createScene('white', [{ facts: moved, tried: [] }]), 'answer').flatMap(({ problems }) => problems), [], text);
  }
});

test('the AI reads about a moment in words, with the last move of the other side', () => {
  const text = describeMoment(seeMoment(missedFork.game, missedFork.facts));
  assert.match(text, /^The pupil \("you"\) is White\. The other side has just played 11… Na5\. The knight goes to a5\./);
  assert.match(text, /^MISTAKE: Nothing was lost, but a chance was missed: you could win a queen for a knight\./m);
  assert.match(text, /^REASON: Your knight on e7 attacks Black's king .* That is a fork\./m, 'without the opening "Ne7+ was better."');
  assert.match(text, /^Before Nxb6 you were winning\. Now the game is about equal\.$/m);
  assert.doesNotMatch(text, /664|%/);
});
