import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { chanceToWin, judge, pickMoments, readGame, withHindsight } from '../../src/chess';
import type { Evaluation, Score } from '../../src/contract';

const at = (score: Score | number, line = '', depth = 16): Evaluation =>
  ({ score: typeof score === 'number' ? { cp: score } : score, line: line.split(' ').filter(Boolean), depth });

describe('the chance to win', () => {
  test('follows the formula of Lichess and adds up to 100 for both sides', () => {
    assert.equal(chanceToWin({ cp: 0 }, 'white'), 50);
    assert.ok(Math.abs(chanceToWin({ cp: 100 }, 'white') - 59.1) < 0.1);
    assert.ok(Math.abs(chanceToWin({ cp: 100 }, 'white') + chanceToWin({ cp: 100 }, 'black') - 100) < 1e-9);
  });

  test('is all or nothing with a forced mate', () => {
    assert.deepEqual([chanceToWin({ mate: 3 }, 'white'), chanceToWin({ mate: 3 }, 'black'), chanceToWin({ mate: -2 }, 'black')], [100, 0, 100]);
  });
});

describe('judging a move', () => {
  test('marks a loss of 5, 10 and 15 points like Lichess', () => {
    const marks = [0, -40, -60, -120, -170, -400].map((after) => judge(at(0), at(after), 'white'));
    assert.deepEqual(marks, [undefined, undefined, '?!', '?', '??', '??']);
    assert.equal(judge(at(0), at(400), 'black'), '??');
  });

  test('forgives a missed mate if the game stays won', () => {
    assert.equal(judge(at({ mate: 2 }), at(900), 'white'), undefined);
    assert.equal(judge(at({ mate: 2 }), at(50), 'white'), '??');
  });

  test('finds nothing to learn in a game that is lost already', () => {
    assert.equal(judge(at(-700), at({ mate: -1 }), 'white'), undefined);
  });
});

describe('picking the moments', () => {
  const game = readGame('1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Nf6 5. d3 d6 6. Nc3 O-O 7. h3 h6 8. a3 a6');
  /** One number for every position, from the starting position on */
  const evaluations = (...scores: number[]) => Array.from({ length: game.moves.length + 1 }, (_, index) => at(scores[index] ?? 0));

  test('takes the biggest losses in the order of the game', () => {
    const wild = evaluations(0, 0, 0, 0, 0, 0, 0, -150, -150, -500, -250, -250, -250, -650, -650, -650, -650);
    assert.deepEqual(pickMoments(game, wild, 'white').map(({ ply }) => ply), [7, 9, 13]);
    assert.deepEqual(pickMoments(game, wild, 'white', 2).map(({ ply }) => ply), [9, 13]);
    assert.deepEqual(pickMoments(game, wild, 'black').map(({ ply, mark }) => [ply, mark]), [[10, '?']]);
    assert.deepEqual(pickMoments(game, wild, 'both', 9).map(({ ply }) => ply), [7, 9, 10, 13]);
  });

  test('does not call an opening from the book a mistake', () => {
    const gambit = evaluations(0, 0, -120);
    assert.equal(pickMoments(game, gambit.map((one, index) => (index > 3 ? at(-120) : one)), 'white').length, 0);
  });

  test('shows a piece that hangs for two moves only once', () => {
    const scores = game.moves.map(({ ply }) => at(ply <= 8 ? 0 : 20, 'a7a6')).concat(at(0));
    scores[9] = at(-400, 'd6c5');
    scores[10] = at(0, 'b1c3');
    scores[11] = at(-420, 'd6c5');
    scores[12] = at(-420, 'a2a3');
    assert.deepEqual(pickMoments(game, scores, 'white').map(({ ply }) => ply), [9]);
  });

  test('leaves out the inaccuracies next to a blunder, but not the mistakes', () => {
    const decided = evaluations(0, 0, 0, 0, 0, 0, 0, -90, -90, -500, -500, -500, -500, -500, -500, -500, -500);
    assert.deepEqual(pickMoments(game, decided, 'white').map(({ ply, mark }) => [ply, mark]), [[9, '??']]);
    const both = evaluations(0, 0, 0, 0, 0, 0, 0, -120, -120, -500, -500, -500, -500, -500, -500, -500, -500);
    assert.deepEqual(pickMoments(game, both, 'white').map(({ ply, mark }) => [ply, mark]), [[7, '?'], [9, '??']]);
  });

  test('takes several inaccuracies if they are all there is', () => {
    const slips = evaluations(0, 0, 0, 0, 0, 0, 0, -90, -90, -180, -180, -210, -210, -210, -210, -210, -210);
    assert.deepEqual(pickMoments(game, slips, 'white').map(({ ply, mark }) => [ply, mark]), [[7, '?!'], [9, '?!']]);
  });

  test('offers only the biggest of many tiny losses', () => {
    const slow = evaluations(0, 0, 0, 0, 0, 0, 0, -30, -30, -90, -90, -150, -150, -230, -230, -270, -270);
    assert.deepEqual(pickMoments(game, slow, 'white').map(({ ply, mark }) => [ply, mark]), [[13, '?!']]);
  });

  test('prefers a tiny loss from the time when the game was still open', () => {
    const turned = evaluations(-260, -260, -260, -260, -260, -260, -260, -340, 0, -58, -58, -58, -58, -58, -58, -58, -58);
    assert.deepEqual(pickMoments(game, turned, 'white').map(({ ply }) => ply), [9]);
  });

  test('gives credit for checkmate, whatever the engine says about the last position', () => {
    const mated = readGame('1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#');
    const scores = mated.moves.map(({ ply }) => at(ply === 7 ? { mate: 1 } : 20)).concat(at(0));
    assert.deepEqual(pickMoments(mated, scores, 'both').map(({ ply }) => ply), [6]);
  });

  test('learns from the game if a short search overlooked a sacrifice', () => {
    const reti = readGame('1. e4 c6 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Nf6 5. Qd3 e5 6. dxe5 Qa5+ 7. Bd2 Qxe5 8. O-O-O Nxe4 9. Qd8+ Kxd8 10. Bg5+ Kc7 11. Bd8#');
    const blind = reti.moves.map(({ ply }) => at(ply <= 17 ? 50 : { mate: ply <= 19 ? 2 : 1 }, '', 12)).concat(at({ mate: 1 }));
    assert.deepEqual(withHindsight(reti, blind)[16], { score: { mate: 3 }, line: ['d3d8'], depth: 12 });
    assert.deepEqual(pickMoments(reti, blind, 'black').map(({ ply, mark }) => [ply, mark]), [[16, '??']]);
  });
});
