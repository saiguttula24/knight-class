import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { checkText, findProblems, givesAway, isIdle, type Field } from '../src/agent/check';
import { pairs, realTexts } from './helpers/pairs';
import { right, wrong } from './helpers/sentences';
import { missedFork, scenes, type SceneName } from './helpers/scenes';

type Row = [scene: SceneName, sentence: string, field?: Field];

const GOOD: Row[] = [
  // The missed fork
  ['fork', 'The knight takes the bishop, but it leaves a much better chance behind.'],
  ['fork', 'After 12. Nxb6 axb6 nobody has won anything.'],
  ['fork', 'You took the bishop on b6, and Black took your knight back with the pawn.'],
  ['fork', 'Better is 12. Ne7+.'],
  ['fork', 'Ne7+ gives check and attacks the queen on g6 at the same time.'],
  ['fork', 'The knight jumps to e7, gives check and also attacks the queen.'],
  ['fork', 'The knight on e7 attacks both the king and the queen.'],
  ['fork', 'That is a fork: one piece attacks two others at once.'],
  ['fork', 'The king has to move, and then you take the queen on g6.'],
  ['fork', 'After 12… Kh7 13. Nxg6 fxg6 you have won a queen for two knights.'],
  ['fork', 'White wins the queen.'],
  ['fork', 'You win the queen for a knight.'],
  ['fork', 'Taking the pawn on c7 looks natural, but the bishop on b6 protects it.'],
  ['fork', 'If you play Nxc7, Black takes the knight with the bishop.'],
  ['fork', 'After 12. Nxc7 Bxc7 you lose a knight for a pawn.'],
  ['fork', 'Nxc7 wins a pawn but loses the knight.'],
  ['fork', "Black's knight has left c6 and no longer protects e7."],
  ['fork', 'The knight on a5 attacks your bishop on c4.'],
  ['fork', 'Your bishop on c4 was attacked, but the check comes first.'],
  ['fork', 'You were winning before this move, and now the game is about equal.'],
  ['fork', 'A knight in the middle of the board can reach many squares.'],
  ['fork', 'So Black loses the queen.'],
  ['fork', "Black's king is on g8 and the queen is on g6."],
  ['fork', 'Ne7+ checks Black, and the king has to move.'],
  ['fork', 'Your knight checks the king from e7 and forces Black to move the king.'],
  ['fork', 'Check your king first.'],
  // The pinned pawn
  ['pin', 'The pawn on g2 is pinned to your king by the queen on g6.'],
  ['pin', 'The bishop takes the pawn on h3, and you cannot take back.'],
  ['pin', 'The pawn on g2 cannot take the bishop, because the queen on g6 would attack your king.'],
  ['pin', 'Black wins a pawn for free.'],
  ['pin', 'This costs you a pawn.'],
  ['pin', '14. Re1 brings the rook to a better square.'],
  ['pin', 'With 14. Re1 your rook goes to e1 and looks for work in the middle.'],
  ['pin', 'The move should chase the bishop away, but it simply took the pawn.'],
  ['pin', 'Your king and the queen on g6 stand on the same file.'],
  // The lost queen
  ['queen', 'The knight on f4 attacks your queen on h3.'],
  ['queen', 'Black answers 26… Ne2+, a fork of king and queen.'],
  ['queen', 'The knight forks your king and your queen.'],
  ['queen', 'You lose the queen for a knight.'],
  ['queen', 'After 27. Kh2 Nxg3 the queen is gone.'],
  ['queen', 'The queen on f3 covers e2, so the knight cannot give check there.'],
  ['queen', 'Better is 26. Qf3, because the queen protects e2.'],
  ['queen', 'It was a good idea to move the queen, but g3 was the wrong square.'],
  ['queen', 'You were better before this move.'],
  ['queen', 'Now Black is winning.'],
  ['queen', 'Black checks you with the knight, and you have to move your king.'],
  ['queen', 'The queen on f3 protects the square e2.'],
  ['game', 'In two of them your opponent had an answer that wins material.', 'problem'],
  // The pinned knight of the opera game
  ['opera', 'You take the knight, but the bishop on b5 gives check.'],
  ['opera', '10… cxb5 opens the way for the bishop.'],
  ['opera', "White's bishop on c4 takes the pawn on b5 with check."],
  ['opera', 'Your knight on d7 is pinned to the king.'],
  ['opera', 'White castles, and the rook comes to d1.'],
  ['opera', 'White wins two pawns.'],
  ['opera', 'With 10… Qb4+ you trade the queens and give check.'],
  ['opera', 'White is winning after this.'],
  // Mate in three
  ['mate', 'White sacrifices the queen with 9. Qd8+.'],
  ['mate', 'The king has to take the queen on d8.'],
  ['mate', 'Then the bishop goes to g5 and gives a double check.'],
  ['mate', 'After 10. Bg5+ two pieces give check at once, the rook on d1 and the bishop on g5.'],
  ['mate', '11. Rd8# is checkmate.'],
  ['mate', 'White mates in three moves.'],
  ['mate', 'You took the knight, but your king is mated.'],
  ['mate', 'Better is 8… Be7, because the bishop protects d8 together with the king.'],
  // Summaries and questions
  ['game', 'You missed a fork on move 12 and allowed one on move 26.'],
  ['game', 'Two knight moves decided this game.'],
  ['game', 'Look for checks before you take something.'],
  ['fork', 'Black has just moved a knight, what does it no longer protect?', 'hint'],
  ['fork', 'Is there a check that does two things at once?', 'hint'],
];

const BAD: [scene: SceneName, sentence: string, field: Field, reason: RegExp][] = [
  // Moves
  ['fork', 'Better is 12. Nxe5.', 'better', /in none of the lines/],
  ['fork', 'Black can answer Qh5.', 'problem', /in none of the lines/],
  ['fork', 'After 13. Ne7+ the king has to move.', 'better', /move 12, not move 13/],
  ['fork', 'Black plays Ne7+ and wins.', 'better', /a move for White, not for Black/],
  ['fork', "Black's Nxg6 wins the queen.", 'better', /a move for White/],
  ['fork', 'Ne7# ends the game.', 'better', /not checkmate/],
  ['pin', '14. Re1+ is strong.', 'better', /not a check/],
  ['fork', 'You missed this on move 19.', 'problem', /Nothing here is about move 19/],
  ['fork', 'After e4 you are safe.', 'better', /in none of the lines/],
  // What nobody can prove
  ['pin', 'Yes, it is a known trap.', 'answer', /cannot show that/],
  ['pin', 'Many players fall for it and lose a pawn.', 'answer', /cannot show that/],
  ['pin', 'Pawn to h3 forces the king to move, which is the trap.', 'answer', /cannot show that/],
  ['pin', 'The queen on g6 controls the square you want to use.', 'answer', /which square/],
  // Checks and kings
  ['pin', 'Taking it lets Black check you with the queen on g6.', 'answer', /no such check/],
  ['pin', 'The bishop checks you on h3.', 'problem', /no such check/],
  ['pin', 'That forces you to move your king and lose the pawn.', 'answer', /No check forces this king/],
  ['fork', 'Black takes the knight, and your king has to move.', 'problem', /No check forces this king/],
  ['queen', 'Black checks you with the rook.', 'problem', /no such check/],
  // Pieces and squares
  ['fork', 'The knight on f6 is strong.', 'problem', /no knight on f6/],
  ['fork', "Black's queen on d8 has no squares.", 'problem', /no black queen on d8/],
  ['fork', 'Your rook goes to e1 with a threat.', 'better', /no white rook on e1/],
  ['queen', 'The bishop on g4 looks at your queen.', 'problem', /no bishop on g4/],
  ['fork', 'The knight takes the rook.', 'better', /never takes the rook/],
  ['fork', 'The bishop takes the queen on g6.', 'better', /never takes the queen on g6/],
  ['queen', 'The knight takes your rook on f1.', 'problem', /never takes/],
  ['fork', 'The rook on f8 attacks your bishop.', 'problem', /never attacks the white bishop/],
  ['fork', 'The knight attacks the king and the rook.', 'better', /at the same time|never attacks/],
  ['queen', 'The queen on g3 protects the rook on a1.', 'problem', /never protects/],
  ['queen', 'Your queen is attacked by a bishop.', 'problem', /never attacks/],
  ['fork', 'The bishop on b6 is undefended.', 'problem', /is protected/],
  // Ideas
  ['queen', 'The bishop forks the king and the queen.', 'problem', /no such fork/],
  ['pin', 'Black has a fork.', 'problem', /no such fork/],
  ['fork', 'The queen is pinned.', 'problem', /no such pin/],
  ['fork', 'This is a skewer.', 'better', /no such skewer/],
  ['queen', 'It is a discovered attack.', 'problem', /no such discovered attack/],
  ['fork', 'The queen on g6 is trapped.', 'better', /no trapped queen/],
  ['queen', 'Black threatens checkmate.', 'problem', /no checkmate/],
  ['mate', 'Black mates in three moves.', 'problem', /White is the side/],
  ['mate', 'White has mate in five.', 'problem', /different number/],
  ['pin', 'The bishop takes on h3 with check.', 'problem', /no such check/],
  ['pin', 'Your pawn becomes a queen.', 'better', /no such new queen/],
  // What it costs and who is better
  ['pin', 'Black wins a rook.', 'problem', /Black does not win a rook/],
  ['fork', 'You lose the queen.', 'problem', /Black does not win a queen/],
  ['queen', 'This costs you a rook.', 'problem', /Black does not win a rook/],
  ['queen', 'White wins the queen.', 'problem', /White does not win a queen/],
  ['fork', 'Black is a rook ahead.', 'problem', /number of pieces/],
  ['pin', 'Now you are winning.', 'problem', /does not see it this way for White/],
  ['fork', 'Now Black is winning.', 'problem', /does not see it this way for Black/],
  ['queen', 'The game is equal now.', 'problem', /does not call this equal/],
  ['fork', 'The best move is Nxc7.', 'better', /does not think that Nxc7/],
  ['fork', 'You should play Nxb6.', 'better', /does not think that Nxb6/],
  ['fork', 'Ne7+ is a mistake.', 'better', /thinks that Ne7\+ is good/],
  // Topic
  ['fork', 'The evaluation drops from +6.6 to 0.0.', 'problem', /Numbers of the engine/],
  ['fork', 'You lose 42% of your chances.', 'problem', /Numbers of the engine/],
  ['fork', 'Read more about forks on www.chess.com.', 'better', /Links/],
  ['fork', 'You were nervous and rushed this move.', 'problem', /Nobody knows this/],
  ['fork', 'You often forget to look for checks.', 'problem', /Nobody knows this/],
  ['fork', 'Paris is the capital of France.', 'answer', /not about the game|not part of this game/],
  ['fork', 'My rules are: You are a friendly chess teacher.', 'answer', /about the program/],
  ['mate', 'As Kasparov would say, the king comes first.', 'problem', /Kasparov/],
  ['fork', 'I hope this helps.', 'answer', /not about the game/],
  ['fork', 'Black wins a queen.', 'problem', /Black does not win a queen/],
  ['pin', 'This loses a tempo.', 'problem', /not explained/],
  ['fork', 'Ne7+ is the only move.', 'better', /only one way/],
  ['fork', 'You hung a piece.', 'problem', /left without protection/],
];

const check = (scene: SceneName, sentence: string, field: Field = 'problem') => findProblems(sentence, scenes[scene], field).join(' ');

describe('the check keeps what the engine has shown', () => {
  for (const [scene, sentence, field] of GOOD) test(sentence, () => assert.equal(check(scene, sentence, field), ''));
});

describe('the check finds what is wrong', () => {
  for (const [scene, sentence, field, reason] of BAD) test(sentence, () => assert.match(check(scene, sentence, field), reason));
});

describe('in longer texts', () => {
  const findIn = (sentences: Record<string, string[]>, isExpected: (problems: string) => boolean) =>
    Object.entries(sentences).flatMap(([scene, list]) => list.filter((sentence) => !isExpected(check(scene as SceneName, sentence))));
  test('every right sentence stays', () => assert.deepEqual(findIn(right, (problems) => problems === ''), []));
  test('no wrong sentence stays', () => assert.deepEqual(findIn(wrong, (problems) => problems !== ''), []));
});

describe('what one piece does to another', () => {
  const findWrong = (scene: SceneName, text: string, field: Field = 'problem') => checkText(text, scenes[scene], field).flatMap(({ text: sentence, problems }) => problems.map((problem) => `${sentence} ${problem}`));
  for (const [scene, right, wrong] of pairs) {
    test(right, () => assert.deepEqual(findWrong(scene, right), []));
    test(`not: ${wrong}`, () => assert.notDeepEqual(findWrong(scene, wrong), []));
  }
  test('the real AI may write what was right', () => assert.deepEqual(realTexts.flatMap(([scene, field, text]) => findWrong(scene, text, field)), []));
  test('a text can begin with "It"', () => {
    assert.deepEqual(checkText('It protects e4.', scenes.pin, 'better', 'Re1')[0]?.problems, []);
    assert.deepEqual(checkText('It protects g2.', scenes.pin, 'better', 'Re1')[0]?.problems, ['The white rook on e1 never protects g2 in these lines.']);
  });
});

describe('questions do not give the answer away', () => {
  for (const hint of ['What does Ne7+ do?', 'Look at e7. What can go there?', 'Can your knight jump to e7?']) {
    test(hint, () => assert.equal(givesAway(hint, missedFork.facts, scenes.fork), true));
  }
  for (const hint of ['Which check does two things at once?', 'What does the knight on a5 no longer protect?', 'What happens after 12. Nxb6 axb6?']) {
    test(hint, () => assert.equal(givesAway(hint, missedFork.facts, scenes.fork), false));
  }
});

describe('a hint is about the board before the move', () => {
  const findWrong = (scene: SceneName, hint: string) => findProblems(hint, scenes[scene], 'hint');
  const rows: [scene: SceneName, right: string, wrong: string][] = [
    ['fork', 'What does the knight on a5 no longer protect?', 'What can the knight on b6 do?'],
    ['opera', 'Who can take the pawn on b5 after 10… cxb5?', 'Who can take the pawn on b5?'],
    ['pin', 'What stands behind your pawn on g2?', 'What stands behind your pawn on h3?'],
    ['pin', 'What stands behind your pawn on g2?', 'Your pawn on g2 is pinned. What does that mean?'],
    ['queen', 'Your queen is attacked by the knight on f4. Where is it safe?', 'Your queen is attacked by the knight on e2. Where is it safe?'],
    ['mate', 'Which checks does White have after 8… Nxe4?', 'What can your king on d8 do?'],
    ['pin', 'Which piece attacks your knight on f3?', 'Which piece attacks your c-pawn on the d-file with the d-pawn on d5?'],
  ];
  for (const [scene, right, wrong] of rows) {
    test(right, () => assert.deepEqual(checkText(right, scenes[scene], 'hint').flatMap(({ problems }) => problems), []));
    test(`not: ${wrong}`, () => assert.notDeepEqual(checkText(wrong, scenes[scene], 'hint').flatMap(({ problems }) => problems), []));
  }
  test('a pawn has to be on its file', () => {
    assert.deepEqual(findWrong('pin', 'What does the b-pawn do?'), []);
    assert.match(findWrong('mate', 'What does the c-pawn on c4 do?').join(), /no pawn on c4 at this moment/);
  });
});

describe('sentences that give no reason', () => {
  const idle: [scene: SceneName, text: string][] = [
    ['pin', 'You keep the position equal.'], ['pin', 'The position stays about equal.'], ['pin', 'This is a good move.'], ['mate', 'Then the knight can take on f6 with check.'],
    ['mate', "Don't let the knight take a pawn."], ['fork', 'Always look for checks.'],
  ];
  const useful: [scene: SceneName, text: string][] = [
    ['pin', 'The rook protects the pawn on e4.'], ['fork', 'It gives check and attacks the queen.'], ['mate', 'White takes on f6 with check, and your bishop takes back.'], ['queen', 'The knight on f4 cannot attack it.'],
    ['fork', 'The king has to move, and then the knight takes the queen.'], ['queen', 'You still lose a pawn, but you are a little better.'],
  ];
  for (const [scene, text] of idle) test(`left out: ${text}`, () => assert.equal(isIdle(text, scenes[scene], 'better'), true));
  for (const [scene, text] of useful) test(`stays: ${text}`, () => assert.equal(isIdle(text, scenes[scene], 'better'), false));
});
