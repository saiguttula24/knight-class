import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Chess, type Square } from 'chess.js';
import { chanceToWin, describeMove, explainWithoutAi, findFacts, readGame, summarizeWithoutAi } from '../../src/chess';
import { hintOf } from '../../src/chess/lesson/hint';
import { viewOf } from '../../src/chess/lesson/topic';
import type { Evaluation, GameMove, MomentFacts } from '../../src/contract';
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

  test('does not name the best move in the hint when the facts are about this move', () => {
    const { better, ...facts } = factsOf('Short', 'Qf6+');
    const about = viewOf({ ...facts, better, played: better, move: { ply: facts.ply, ...better.moves[0]! } });
    assert.equal(hintOf('position', about, 0), 'What would Black like to do next, and which move makes that harder?');
  });

  test('does not praise a move that has let a bigger chance go', () => {
    const small = momentIn('5rk1/p3qppp/8/3p4/n7/8/PP3PPP/3Q1RK1 w - - 0 24', [270, 'd1d5 a7a5 d5b3'], [900, 'd1a4 a7a6 f1d1']);
    assert.match(explainWithoutAi(small).problem, /You are still clearly better, but less than before\.$/);
  });

  test('does not call it a missed chance if the move wins just as much', () => {
    const takesToo = momentIn('r5k1/pp2qppp/8/3p4/8/1BN1P3/PP3PPP/3Q2K1 w - - 0 20', [150, 'c3d5 e7d6 e3e4'], [400, 'b3d5 a8d8 d1f3']);
    const { title, problem } = explainWithoutAi(takesToo);
    assert.equal(title, 'Part of the advantage is gone');
    assert.match(problem, /before this move you were clearly better, and now you are a little better\.$/);
  });

  test('does not call a rook for a knight and a pawn a missed win, because that is a trade', () => {
    const trade = momentIn('1r4k1/p4ppp/5r2/3N4/8/8/1P3PPP/3R2K1 w - - 0 24', [-400, 'd1d4 g8f8 g2g3 h7h6'], [-100, 'd5f6 g7f6 h2h3 b8b2']);
    assert.equal(trade.better.material, 'White wins a rook for a knight and a pawn.');
    assert.equal(explainWithoutAi(trade).title, 'A difficult position gets harder');
  });

  test('names the new queen in the title, and not the knight that the pawn takes', () => {
    const { title, better } = explainWithoutAi(momentIn('2n5/1P4k1/8/p7/8/8/5PPP/6K1 w - - 0 40', [-250, 'h2h3 c8a7 g1f1 a5a4'], [1300, 'b7c8q a5a4 c8a6 a4a3']));
    assert.equal(title, 'A chance to get a new queen');
    assert.match(better, /You get a new queen and win a knight\.$/);
  });

  test('does not call it greedy to take something that is taken back at once', () => {
    const swap = momentIn('r1b3k1/5ppp/1pp5/p7/1P6/4P3/5PPP/R4RK1 w - - 0 20', [40, 'b4a5 b6a5 f1c1 a8b8 c1c6'], [320, 'b4b5 c8b7 b5c6 b7c6']);
    const { title, problem } = explainWithoutAi(swap);
    assert.equal(title, 'The advantage is gone');
    assert.match(problem, /^Black answers bxa5\. .* before this move you were clearly better, and now the game is about equal\.$/);
  });

  test('names a trick only if the answer brings it, and not one that follows many moves later', () => {
    const opens = momentIn('r1bqk2r/pp1n1ppp/4p3/3pN3/3P4/3B4/PPP2PPP/R1BQ1RK1 b kq - 0 10', [900, 'f7f6 d1h5 g7g6 e5g6 h7g6 h5h8 d7f8 d3g6 e8d7'], [30, 'd7e5 d4e5 e8g8']);
    const { title, problem } = explainWithoutAi(opens);
    assert.equal(title, 'This move costs a rook and two pawns');
    assert.equal(problem, 'White answers Qh5+. It gives check. After hxg6 comes Qxh8+, which takes your rook. In the end you lose a rook and two pawns and get only a knight for it.');
    assert.match(explainWithoutAi(factsOf('poisoned', 'Qxb2')).problem, /^White answers Nxd5\. Later comes Nc7\+\. The knight on c7 attacks your king/);
  });

  test('says why the pupil cannot take back, if the board shows it', () => {
    const problem = (fen: string, line: string, better: string) => {
      const loses = fen.includes(' w ') ? -600 : 600;
      return explainWithoutAi(momentIn(fen, [loses, line], [0, better])).problem;
    };
    const pinned = 'r3k2r/pppq1ppp/1bn5/1B6/8/5N2/PPP2PPP/R2Q1RK1 b kq - 0 12';
    assert.match(problem(pinned, 'b6d4 d1d4 e8c8 d4g7', 'd7d1 f1d1'), / If your knight on c6 takes back, White's bishop on b5 takes your queen on d7\. /);
    const forked = '2r3k1/pp3ppp/8/3p4/5n2/2N5/PP3PPP/2R3K1 w - - 0 25';
    assert.match(problem(forked, 'a2a3 c8c3 c1f1 f4e2', 'c3b5 c8c1'), / If your pawn on b2 takes back, Ne2\+ attacks your king on g1 and the rook on c1 at the same time\. /);
    const mated = '4r1k1/5ppp/4b3/3N4/8/8/P4PPP/3R2K1 w - - 0 25';
    assert.match(problem(mated, 'a2a3 e6d5 g2g3 d5f3', 'd5c3 e6c4'), / If your rook on d1 takes back, Re1# is checkmate\. /);
    assert.doesNotMatch(problem(forked, 'a2a3 c8c3 b2c3 f4e2', 'c3b5 c8c1'), /takes back,/);
  });

  test('says why the opponent cannot take back after the better move', () => {
    const pinned = '6k1/5ppp/4q3/5p2/4b1P1/8/5P1P/4R1K1 w - - 0 30';
    const { better } = explainWithoutAi(momentIn(pinned, [-400, 'h2h3 f5g4 h3g4 g7g6'], [-150, 'g4f5 e6c6 f2f3 e4d5']));
    assert.match(better, /The pawn on g4 takes the pawn on f5\. If Black's bishop on e4 takes back, your rook on e1 takes Black's queen on e6\. /);
  });

  test('says what follows if the better move does not save the piece in danger either', () => {
    const pinsTheRook = momentIn('r3k1r1/p2b4/2p2pN1/nB6/3PP3/8/PK4PP/2R4R w q - 0 22', [-145, 'b5c4 g8g6 h2h4'], [145, 'b5e2 g8g6 e2h5 e8f7 h2h4']);
    const { problem, better } = explainWithoutAi(pinsTheRook);
    assert.match(problem, /Bc4 does not help it, and Black takes it with Rxg6\./);
    assert.match(better, /^Be2 was \w+\. If Black takes your knight on g6 with Rxg6, you answer Bh5\. It attacks Black's rook on g6\. You stay a little better\.$/);
  });

  /** The last of these moves, which begin in any position, and what an engine could have found before and after it */
  const lastOf = (start: string, line: string, played: Evaluation, better: Evaluation) => {
    const moves: GameMove[] = [];
    for (const uci of line.split(' ')) moves.push({ ply: moves.length + 1, ...describeMove(moves.at(-1)?.after ?? start, uci) });
    const [chanceBefore, chanceAfter] = [better, played].map(({ score }) => chanceToWin(score, moves.at(-1)!.color));
    const moment = { ply: moves.length, mark: '??' as const, chanceBefore: chanceBefore!, chanceAfter: chanceAfter! };
    return explainWithoutAi(findFacts({ moves }, moment, played, better));
  };

  test('does not blame a move for what was lost in the exchange before it', () => {
    const played = { score: { cp: -539 }, line: ['e8e7', 'a1e1', 'e7d7'], depth: 16 };
    const better = { score: { mate: 3 }, line: ['b7c8', 'e7d8', 'a1e1', 'e8f8', 'c8d8'], depth: 16 };
    const { title, problem } = lastOf('2rqk2r/1Q2bppp/3p4/3P4/1pP2P2/1P6/P5PP/R3R1K1 w - - 3 25', 'e1e7 d8e7 b7e7', played, better);
    assert.equal(title, 'There was a checkmate');
    assert.equal(problem, 'You could force checkmate, and Qxe7+ lets the chance go. Now Black is clearly better.');
  });

  test('does not ask to take back if the move takes something bigger', () => {
    const start = 'r2qkb1r/1pp4p/2n3p1/3bNp1Q/2Bpn3/8/PPPP1PPP/R1B1R1K1 w kq - 0 11';
    const better = { score: { cp: 260 }, line: ['h5g6', 'e8d7', 'c4d5'], depth: 16 };
    const takesTheRook = lastOf(start, 'e5g6 h7g6 h5h8', { score: { cp: -160 }, line: ['d5c4', 'f2f3'], depth: 16 }, better);
    assert.match(takesTheRook.problem, /^Qxh8 misses a chance\. Black's pawn on g6 is attacked by your queen on h5 and not protected\./);
    const goesAway = lastOf(start, 'e5g6 h7g6 h5h3', { score: { cp: -500 }, line: ['d5c4', 'f2f3'], depth: 16 }, better);
    assert.match(goesAway.problem, /^Black has just taken your knight with the pawn, and Qh3 does not take back\./);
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

/** A made-up moment in any position, with lines and scores that an engine could have found */
function momentIn(fen: string, played: [cp: number, line: string], better: [cp: number, line: string]): MomentFacts {
  const read = ([cp, line]: [number, string]) => ({ score: { cp }, depth: 16, line: line.split(' ') });
  const [answer, best] = [read(played), read(better)];
  const { text, ...move } = describeMove(fen, answer.line[0]!);
  const [chanceBefore, chanceAfter] = [best, answer].map(({ score }) => chanceToWin(score, move.color));
  const moment = { ply: 1, mark: '??' as const, chanceBefore: chanceBefore!, chanceAfter: chanceAfter! };
  return findFacts({ moves: [{ ply: 1, ...move }] }, moment, { ...answer, line: answer.line.slice(1) }, best);
}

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
        assert.doesNotMatch(text, /\bcheck\. It gives check/);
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
  const summarize = (name: string, ...moves: string[]) => {
    const moments = moves.map((san) => factsOf(name, san));
    return summarizeWithoutAi(moments, moments[0]!.move.color);
  };

  test('of one move says what it changed, and nothing about the rest of the game', () => {
    const { summary, practice } = summarize('beginner', 'Nd4');
    assert.equal(summary, 'One move stands out: Nd4 on move 9. Before it you were a little better, and after it White is clearly better. Something on the board needed an answer, and it did not get one.');
    assert.match(practice, /^After every move of your opponent/);
    assert.equal(summarize('Noah', 'Rb8').summary, 'One small slip stands out: Rb8 on move 14. There was a stronger move, and your position got worse.');
  });

  test('of several moves says what they have in common, or which one was the worst', () => {
    assert.equal(
      summarize('last row', 'Qxb7', 'Bh5', 'h4').summary,
      'Three moves cost you the most: Qxb7 on move 19, Bh5 on move 20 and h4 on move 38. In two of them your opponent had an answer that wins material. Before move 19 you were winning.',
    );
    assert.equal(
      summarize('Légal', 'g6', 'Bxd1').summary,
      'Two moves cost you the most: g6 on move 4 and Bxd1 on move 5. The most expensive one was Bxd1. On that move your king was in more danger than it looked. Before move 4 the game was about equal.',
    );
  });

  test('says only what is true for every mistake of its kind', () => {
    assert.match(summarize('Englund', 'Qxb2').summary, / There was a stronger move, and your position got worse\.$/);
    assert.match(summarize('fishing pole', 'hxg4').summary, / There was a stronger move, and your position got worse\.$/);
    assert.match(summarize('castle long', 'Nxe4').summary, / Your opponent had an answer that wins material\.$/);
    assert.match(summarize('Lasker', 'Bxb4').summary, / Something on the board needed an answer, and it did not get one\.$/);
  });

  test('has something to say about a game without mistakes', () => {
    assert.match(summarizeWithoutAi([], 'white').summary, /no big mistake by White/);
  });
});
