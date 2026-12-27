import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Chess, type Square } from 'chess.js';
import { explainWithoutAi, findFacts, readGame, summarizeWithoutAi } from '../../src/chess';
import type { MomentFacts } from '../../src/contract';
import { SAMPLES } from './samples';

const LESSONS = SAMPLES.map(({ name, moves, moments }) => {
  const game = readGame(moves);
  return { name, facts: moments.map((moment) => findFacts(game, moment, moment.played, moment.better)) };
});
const factsOf = (name: string, san: string): MomentFacts => {
  const facts = LESSONS.find((lesson) => lesson.name.includes(name))?.facts.find(({ move }) => move.san === san);
  assert.ok(facts, `${name}: ${san}`);
  return facts;
};
const everyLesson = LESSONS.flatMap(({ name, facts }) => facts.map((one, index) => ({ name: `${name}: ${one.move.san}`, facts: one, told: explainWithoutAi(one, index) })));

describe('the facts of a moment', () => {
  test('begin with the move of the game and with the better move', () => {
    const { played, better, move } = factsOf('Réti', 'Nxe4');
    assert.deepEqual([played.moves[0]?.san, played.moves[1]?.san, better.moves[0]?.san], ['Nxe4', 'Qd8+', 'Be7']);
    assert.deepEqual([played.moves[0]?.before, played.chance, better.kind], [move.before, 0, 'better']);
  });

  test('say what is in danger and what can be taken', () => {
    assert.deepEqual(factsOf('beginner', 'Nd4').dangers, [
      "Your knight on f6 is attacked by White's pawn on g5, which is worth less.",
      'Your pawn on h6 is attacked twice and protected only once.',
    ]);
    assert.deepEqual(factsOf('beginner', 'Nbd2').dangers[0], "Black's knight on f6 is attacked by your pawn on g5, which is worth less.");
  });

  test('name a checkmate that is threatened, and a piece that can be taken back', () => {
    assert.equal(factsOf('scholar', 'Nf6').dangers[0], 'White threatens checkmate with Qxf7#.');
    assert.equal(factsOf("Légal", 'Bxd1').dangers[0], 'White has just taken your pawn, and you can take back on e5.');
  });

  test('count an exchange from its first capture', () => {
    const { better, balance } = factsOf('Noah', 'Qxd4');
    assert.equal(balance, 'Black is a pawn ahead.');
    assert.equal(better.material, undefined);
  });

  test('keep the small letter of a pawn move at the start of a sentence', () => {
    const check = factsOf('Lasker', 'Bxb4').played.ideas.find(({ idea }) => idea === 'check');
    assert.equal(check?.text, 'exf2+ is check, so White has to answer it at once.');
  });

  test('do not promise what the engine only sees at the end of a long line', () => {
    assert.equal(factsOf('Anderssen', 'Nf6+').better.material, undefined);
    assert.equal(factsOf('poisoned', 'Qxb2').played.material, 'White wins a rook for two pawns.');
  });

  test('take only a few milliseconds', () => {
    const { moves, moments } = SAMPLES[0] ?? assert.fail();
    const game = readGame(moves);
    const started = performance.now();
    for (let round = 0; round < 20; round++) for (const moment of moments) findFacts(game, moment, moment.played, moment.better);
    // Less than 10 on a laptop. Tests also run on busy build machines.
    assert.ok((performance.now() - started) / (20 * moments.length) < 40);
  });
});

describe('a lesson without AI', () => {
  test('explains the double check that decided Réti against Tartakower', () => {
    const told = explainWithoutAi(factsOf('Réti', 'Nxe4'));
    assert.match(told.problem, /^After Nxe4 White answers Qd8\+, and the checkmate cannot be stopped any more\. The line ends with Bd8#\. Bg5\+ is a double check/);
    assert.match(told.better, /^Be7 was better\. It protects d8\. After it, Qd8\+ does not lead to checkmate\./);
    assert.equal(told.hint, 'Which checks does White have after Nxe4?');
  });

  test("sees the threat in the scholar's mate", () => {
    const told = explainWithoutAi(factsOf('scholar', 'Nf6'));
    assert.equal(told.title, 'White was threatening checkmate');
    assert.equal(told.problem, 'White was threatening Qxf7#, and Nf6 does not stop it. Your king cannot take the queen on f7, because the bishop on c4 protects it.');
    assert.match(told.better, /^g6 was better\. It blocks the way of White's queen on h5, so Qxf7# is not possible any more\./);
  });

  test('explains why the pinned knight can take in the elephant trap', () => {
    assert.match(explainWithoutAi(factsOf('elephant', 'Nxd5')).problem, /The knight on f6 looks pinned to the queen on d8 by your bishop on g5, but after Bxd8 Black has Bb4\+\./);
  });

  test('calls a sacrifice a sacrifice and not a trade', () => {
    const { problem } = explainWithoutAi(factsOf('Deep Blue', 'h6'));
    assert.match(problem, /White gives up a knight for a pawn, and it is worth it/);
    assert.doesNotMatch(problem, /only a trade/);
  });

  test('says which piece was in danger before the move', () => {
    const told = explainWithoutAi(factsOf('beginner', 'Nd4'));
    assert.equal(told.title, 'The knight on f6 needed help');
    assert.equal(told.better, 'Nh5 was better. It brings your knight to safety. You stay a little better.');
  });

  test('names the chance that was missed', () => {
    const told = explainWithoutAi(factsOf('beginner', 'Nbd2'));
    assert.equal(told.title, 'A chance to win a knight');
    assert.equal(told.hint, "Something of Black's is not safe. What is it?");
  });

  test('calls it a trade only if both sides take the same on one square', () => {
    assert.match(explainWithoutAi(trade()).problem, /^Black answers Bxf6\. The bishop takes the bishop on f6\. That is only a trade, but/);
    assert.doesNotMatch(explainWithoutAi(factsOf('fishing pole', 'hxg4')).problem, /only a trade/);
  });

  test('knows that castling is still possible after the better move', () => {
    assert.equal(explainWithoutAi(factsOf('Siberian', 'Qc7')).better, 'a6 was better. A good line goes on with O-O and b5. The game stays about equal.');
  });

  test('writes the check without the sign for checkmate when the better move has stopped it', () => {
    assert.match(explainWithoutAi(factsOf("fool's", 'g4')).better, /^e4 was better\. After it, Qh4\+ does not lead to checkmate\./);
    assert.match(explainWithoutAi(factsOf('walks into mate', 'Ke7')).better, /^Nc6 was better\. After it, Qxe5\+ does not lead to checkmate\. It protects your pawn on e5\. It brings/);
  });

  test('blames the line that a capture opens, not the attacker that it took', () => {
    const told = explainWithoutAi(factsOf('castle long', 'Nxe4'));
    assert.equal(told.title, 'The knight opens a line for Black');
    assert.match(told.problem, /^Your knight leaves c3 and opens the line from Black's bishop to your queen on d2\./);
  });

  test('asks what a piece protected, if it took back and left its post', () => {
    assert.equal(explainWithoutAi(factsOf('Halosar', 'Qxf3')).hint, 'What does your queen on d1 protect?');
  });

  test('does not send the pupil to checks and captures when the stronger move is a quiet one', () => {
    assert.equal(explainWithoutAi(factsOf('Short', 'Qf6+')).hint, "What is Black's best answer to Qf6+?");
  });

  test('gives advice that fits the mistake', () => {
    assert.equal(explainWithoutAi(factsOf('Englund', 'Qxb2')).remember, 'Before you take something, ask what your opponent gets for it.');
    assert.equal(explainWithoutAi(factsOf('Englund', 'Bc3')).title, 'The rook has no safe square');
    assert.doesNotMatch(explainWithoutAi(factsOf('protected knight', 'Qxc5'), 2).remember, /pawn/);
  });

  test('knows a stalemate when it sees one', () => {
    const facts = stalemate();
    const told = explainWithoutAi(facts);
    assert.equal(told.problem, 'After Qf7 Black has no legal move and is not in check. That is stalemate, and the game is a draw. You were winning before it.');
  });
});

/** A made-up moment: facts can come from any position, not only from a whole game. */
function stalemate(): MomentFacts {
  const before = '7k/8/6K1/8/8/8/8/5Q2 w - - 0 60';
  const [stale, good] = ['f1f7', 'f1f8'].map((uci) => {
    const chess = new Chess(before);
    const { san, lan, after } = chess.move({ from: uci.slice(0, 2), to: uci.slice(2) });
    return { san, uci: lan, color: 'white' as const, before, after, text: san === 'Qf7' ? 'The queen goes to f7. Stalemate, so the game is a draw.' : 'The queen goes to f8. Checkmate.' };
  });
  assert.ok(stale && good);
  return {
    ply: 119, mark: '??', chanceBefore: 100, chanceAfter: 50, move: { ...stale, ply: 119 }, balance: 'White is a queen ahead.', dangers: [],
    played: { kind: 'played', moves: [stale], score: { cp: 0 }, chance: 50, ideas: [] },
    better: { kind: 'better', moves: [good], score: { mate: 1 }, chance: 100, ideas: [{ idea: 'mate', text: "White's queen on f8 gives checkmate." }] },
  };
}

/** A made-up moment: a bishop takes a knight and is taken back. */
function trade(): MomentFacts {
  const game = readGame('d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bxf6 Bxf6');
  const line = (cp: number, moves: string) => ({ score: { cp }, depth: 16, line: moves.split(' ') });
  return findFacts(game, { ply: 13, mark: '?!', chanceBefore: 53, chanceAfter: 48 }, line(-10, 'e7f6 c4d5 e6d5'), line(30, 'g5h4 b7b6 c4d5'));
}

describe('every lesson', () => {
  for (const { name, facts, told } of everyLesson) {
    test(`is complete, short and true: ${name}`, () => {
      const texts = [told.title, told.hint, told.problem, told.better, told.remember];
      assert.ok(told.title.length <= 60);
      for (const text of texts) {
        assert.match(text, /^\S.{8,440}\S$/);
        assert.doesNotMatch(text, /undefined|NaN| {2}|centipawn|engine score|—|;|!/);
      }
      const [best] = facts.better.moves;
      assert.ok(best && !told.hint.includes(best.san), 'the hint names the move');

      const boards = [facts.move.before, ...[...facts.played.moves, ...facts.better.moves].map(({ after }) => after)].map((fen) => new Chess(fen));
      for (const [phrase, piece, square] of [...texts, ...facts.dangers].join(' ').matchAll(/\b(pawn|knight|bishop|rook|queen|king) on ([a-h][1-8])/g)) {
        const letter = piece === 'knight' ? 'n' : piece?.charAt(0);
        assert.ok(boards.some((board) => board.get(square as Square)?.type === letter), `there is no ${phrase}`);
      }
    });
  }

  test('sounds different from the others of the same game', () => {
    const { facts } = LESSONS.find(({ name }) => name.includes('Morphy')) ?? assert.fail();
    const told = facts.map((one, index) => explainWithoutAi(one, index));
    assert.equal(new Set(told.map(({ remember }) => remember)).size, told.length);
    assert.equal(new Set(told.map(({ better }) => better.split('.')[0]?.split(' ').slice(1).join(' '))).size, told.length);
  });
});

describe('the summary', () => {
  test('names the moves, what they have in common and one thing to practice', () => {
    const { summary, practice } = summarizeWithoutAi([factsOf('beginner', 'Nd4')], 'black');
    assert.equal(summary, 'One move cost you the most: Nd4 on move 9. On that move something on the board needed an answer, and it did not get one. Before move 9 you were a little better.');
    assert.match(practice, /^After every move of your opponent/);
  });

  test('says only what is true for every mistake of its kind', () => {
    const said = (name: string, san: string) => summarizeWithoutAi([factsOf(name, san)], factsOf(name, san).move.color).summary;
    assert.match(said('Englund', 'Qxb2'), /On that move there was a stronger move, and your position got worse\./);
    assert.match(said('fishing pole', 'hxg4'), /On that move there was a stronger move, and your position got worse\./);
    assert.match(said('castle long', 'Nxe4'), /On that move your opponent had an answer that wins material\./);
    assert.match(said('Lasker', 'Bxb4'), /On that move something on the board needed an answer, and it did not get one\./);
  });

  test('has something to say about a game without mistakes', () => {
    assert.match(summarizeWithoutAi([], 'white').summary, /no big mistake by White/);
  });
});
