import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { dropSentences, isRepeated, splitSentences, tellAsPossible, tidy } from '../src/agent/text';
import { scenes } from './helpers/scenes';

describe('texts of the AI are tidied up', () => {
  const rows: [written: string, tidied: string][] = [
    ['**Better** is 12.Ne7!', 'Better is 12. Ne7+.'],
    ['After 12...axb6 nothing happens!', 'After 12… axb6 nothing happens.'],
    ['You played Nxb6?? — a pity; look again.', 'You played Nxb6, a pity, look again.'],
    ['“Ne7+” gives check', '"Ne7+" gives check'],
    ['The knight on e7 is strong', 'The knight on e7 is strong'],
    ['You missed forks and hung pieces.', 'You missed forks and left pieces without protection.'],
    ['Do not hang your own pieces.', 'Do not leave your own pieces without protection.'],
    ['The knight is hanging, and a hanging knight is lost.', 'The knight is without protection, and an unprotected knight is lost.'],
    ['White moves his queen, and you attack him.', 'White moves their queen, and you attack them.'],
    ['The queen hangs.', 'The queen is without protection.'],
  ];
  for (const [written, tidied] of rows) test(written, () => assert.equal(tidy(written, scenes.fork), tidied));
});

describe('what can follow is not told as if it had happened', () => {
  const rows: [written: string, told: string][] = [
    ['You played Nf6. White answered Qb3 and then took the pawn. You lost a pawn.', 'You played Nf6. White answers Qb3 and then takes the pawn. You lose a pawn.'],
    ['Your pawn on f7 was attacked by the queen and the bishop, and nothing could take back.', 'Your pawn on f7 is attacked by the queen and the bishop, and nothing can take back.'],
    ['The knight on f4 went to e2 and attacked your king and your queen.', 'The knight on f4 goes to e2 and attacks your king and your queen.'],
    ['You took the knight, and White checked you with the bishop.', 'You took the knight, and White checks you with the bishop.'],
    ['Your pieces were pinned, and both had no square.', 'Your pieces are pinned, and both have no square.'],
    ['You lost a queen and two pawns for a bishop.', 'You lose a queen and two pawns for a bishop.'],
    ['You missed a chance to win a queen.', 'You missed a chance to win a queen.'],
    ['Your knight looks pinned, but it took the pawn.', 'Your knight looks pinned, but it takes the pawn.'],
    ['Before this move you were better, and then White won a pawn.', 'Before this move you were better, and then White wins a pawn.'],
  ];
  for (const [written, told] of rows) test(written, () => assert.equal(tellAsPossible(written), told));
});

test('the number of a move does not end a sentence', () => {
  assert.deepEqual(splitSentences('After 12. Nxb6 Black plays 12… axb6. Better is 12. Ne7+. Why? The king is on g8. It has to move.'),
    ['After 12. Nxb6 Black plays 12… axb6.', 'Better is 12. Ne7+.', 'Why?', 'The king is on g8.', 'It has to move.']);
});

test('a sentence that leans on a removed one goes as well', () => {
  const sentences = ['One.', 'Wrong.', 'This proves it.', 'So it is.', 'Another one.'];
  assert.deepEqual(dropSentences(sentences, (sentence) => sentence === 'Wrong.'), ['One.', 'Another one.']);
});

test('the same words in another order are a repetition', () => {
  assert.equal(isRepeated('Look for every check before you take something.', 'Before you take something, look for every check.'), true);
  assert.equal(isRepeated('Look for every check before you take something.', 'Count the attackers of a square first.'), false);
  assert.equal(isRepeated('That is a fork.', 'That is a fork.'), false);
});
