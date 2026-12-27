import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agrees } from '../src/agent/agree';
import { seeMoment } from '../src/agent/scene';
import { greedyKnight, lostQueen, missedFork } from './helpers/scenes';

// The question is about one move, and the answer has to be right for this move.
const fork = seeMoment(missedFork.game, missedFork.facts, [greedyKnight]), queen = seeMoment(lostQueen.game, lostQueen.facts);
const rows: [asked: string, text: string, isRight: boolean, moment?: typeof fork][] = [
  ['Nxc7', 'The bishop takes your knight, and you lose a piece for a pawn.', true],
  ['Nxc7', 'The pawn is not free. After Bxc7 your knight is gone.', true],
  ['Nxc7', 'The pawn on c7 is free to take.', false],
  ['Nxc7', 'The bishop on b6 looks at c7, but you are still a little better.', false],
  ['Nxc7', 'You win a pawn.', false],
  ['Nxb6', 'You miss a chance to win the queen.', true],
  ['Nxb6', 'You take the bishop, and Black takes the knight. The game is about equal.', false],
  ['Ne7+', 'It attacks the king and the queen at the same time.', true],
  ['Ne7+', 'It is a nice move for your knight.', false],
  ['Qg3', 'The knight goes to e2 and forks your king and your queen.', true, queen],
  ['Qg3', 'Your queen is still fine on g3.', false, queen],
  ['a3', 'Nobody has looked at this move.', true],
];
for (const [asked, text, isRight, moment = fork] of rows) test(`${isRight ? 'fits' : 'does not fit'} ${asked}: ${text}`, () => assert.equal(agrees(text, moment, asked), isRight));
