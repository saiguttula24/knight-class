import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { GameError, fromMoves, readGame } from '../../src/chess';

const sans = (text: string): string => readGame(text).moves.map((move) => move.san).join(' ');
const complaint = (read: () => unknown): string => {
  try {
    read();
  } catch (error) {
    assert.ok(error instanceof GameError);
    return error.message;
  }
  return assert.fail('This should not be a game.');
};

describe('reading a game', () => {
  test('takes a PGN from Lichess with clock times, evaluations and variations', () => {
    const game = readGame(`[Event "Rated Blitz game https://lichess.org/abcd1234"]
[Site "https://lichess.org/abcd1234"]
[Date "2023.05.17"]
[White "Anna_K"]
[Black "Müller, Jürgen"]
[Result "1-0"]
[Variant "Standard"]

1. e4 { [%eval 0.18] [%clk 0:03:00] } 1... e5 { [%clk 0:03:00] } 2. Nf3 $1 Nc6?! (2... Nf6 { Petrov (Russian) } 3. Nxe5 (3. d4)) 3. Bb5 a6 { Morphy } 1-0`);
    assert.equal(game.moves.map((move) => move.san).join(' '), 'e4 e5 Nf3 Nc6 Bb5 a6');
    assert.deepEqual([game.white, game.black, game.event, game.year, game.result], ['Anna_K', 'Müller, Jürgen', 'Rated Blitz game', '2023', '1-0']);
  });

  test('knows the position before and after every move', () => {
    const [first, second] = readGame('1. e4 c5').moves;
    assert.equal(first?.after, second?.before);
    assert.deepEqual([second?.ply, second?.color, second?.uci], [2, 'black', 'c7c5']);
  });

  test('takes moves without numbers, with numbers glued to them, and with Windows line ends', () => {
    assert.equal(sans('e4 e5 Nf3'), 'e4 e5 Nf3');
    assert.equal(sans('1.e4 e5\r\n2.Nf3 Nc6\r\n3.Bc4'), 'e4 e5 Nf3 Nc6 Bc4');
    assert.equal(sans('1.\ne4\ne5\n2.\nNf3\nNc6'), 'e4 e5 Nf3 Nc6');
  });

  test('takes the ways in which books and chats write moves', () => {
    assert.equal(sans('1.♘f3 d5 2.g3 ♞f6 3.♗g2 e6 4.0–0'), 'Nf3 d5 g3 Nf6 Bg2 e6 O-O');
    assert.equal(sans('1. e2-e4 e7-e5 2. Ng1-f3 Nb8-c6 3. Bf1:b5?'), 'e4 e5 Nf3 Nc6 Bb5');
    assert.equal(sans('e2e4 e7e5 g1f3'), 'e4 e5 Nf3');
    assert.equal(sans('1. e4 d5 2. e:d5 Qxd5 3. nc3 qa5'), 'e4 d5 exd5 Qxd5 Nc3 Qa5');
    assert.equal(sans('Look at this: 1. e4 e5, then 2. Nf3 and I played Nc6. What a game!'), 'e4 e5 Nf3 Nc6');
  });

  test('is not confused by a sad face', () => {
    assert.equal(sans('1. e4 e5 2. Nf3 and then I lost :('), 'e4 e5 Nf3');
  });

  test('takes German and Spanish letters', () => {
    assert.equal(sans('1. e4 e5 2. Sf3 Sc6 3. Lb5 a6 4. Lxc6 dxc6 5. O-O Dd6 6. Te1'), 'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 O-O Qd6 Re1');
    assert.equal(sans('1. e4 e5 2. Cf3 Cc6 3. Ab5'), 'e4 e5 Nf3 Nc6 Bb5');
  });

  test('takes en passant with a note, and promotions in several forms', () => {
    assert.equal(sans('1. e4 a6 2. e5 d5 3. exd6 e.p.'), 'e4 a6 e5 d5 exd6');
    const race = '1. h4 g5 2. hxg5 h6 3. gxh6 Nf6 4. h7 Ng8 5.';
    for (const promotion of ['hxg8=Q', 'hxg8Q', 'hxg8(Q)', 'hxg8']) assert.match(sans(`${race} ${promotion}`), /hxg8=Q$/);
    assert.match(sans(`${race} hxg8=N`), /hxg8=N$/);
  });

  test('stops after the first of two games', () => {
    assert.equal(sans('1. e4 e5 1-0\n\n1. d4 d5 0-1'), 'e4 e5');
    assert.equal(sans('[White "A"]\n\n1. e4 e5 *\n\n[White "B"]\n\n1. d4 d5'), 'e4 e5');
    assert.equal(sans('1. e4 e5 2. Nf3\n1. d4 d5'), 'e4 e5 Nf3');
  });

  test('believes the board more than a wrong result', () => {
    assert.equal(readGame('[Result "0-1"]\n\n1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#').result, '1-0');
  });

  test('keeps only harmless characters of names', () => {
    const game = readGame('[White "<img src=x onerror=alert(1)>Eve{}"]\n[Black "?"]\n[Event "https://bad.example/page"]\n\n1. e4');
    assert.deepEqual([game.white, game.black, game.event], ['Eve', undefined, undefined]);
    assert.equal(readGame(`[White "${'x'.repeat(200)}"]\n\n1. e4`).white?.length, 40);
  });
});

describe('a text that is no game', () => {
  test('names the move that is not possible', () => {
    assert.match(complaint(() => readGame('1. e4 e5 2. Nf9')), /^Move 2 for White, Nf9, is not possible in this position\. Check this move/);
    assert.match(complaint(() => readGame('1. e4 e5 2. Nf3 Nf3')), /^Move 2 for Black, Nf3, is not possible/);
    assert.match(complaint(() => readGame('1. f3 e5 2. g4 Qh4# 3. a3')), /^Move 3 for White, a3, comes after the end of the game\. It was already checkmate/);
  });

  test('asks which piece is meant', () => {
    assert.match(complaint(() => readGame('1. Nf3 d5 2. d4 Nf6 3. Nd2')), /^Move 3 for White, Nd2, can mean Nbd2 or Nfd2\./);
  });

  test('says what to do with links, positions, set-up games and half games', () => {
    assert.match(complaint(() => readGame('https://lichess.org/abcd1234')), /only a link.*copy its PGN/);
    assert.match(complaint(() => readGame('r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3')), /single position/);
    assert.match(complaint(() => readGame('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1')), /single position/);
    assert.equal(readGame('1. e4 e5 rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2').moves.length, 2);
    assert.match(complaint(() => readGame('[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n\n1. e4')), /set up\. Only games from the normal starting position/);
    assert.match(complaint(() => readGame('[Variant "Chess960"]\n\n1. e4')), /Chess960/);
    assert.match(complaint(() => readGame('[Variant "Atomic"]\n\n1. e4')), /other rules \(Atomic\)/);
    assert.match(complaint(() => readGame('24. Nd5 exd5 25. Rxe7')), /starts with move 24/);
    assert.match(complaint(() => readGame('')), /Paste the moves of a game first/);
    assert.match(complaint(() => readGame('Hello there')), /no moves in this text/);
    assert.match(complaint(() => readGame('1. e4 { and then e5')), /comment starts with \{ and never ends/);
    assert.match(complaint(() => readGame('1. e4 e5 (1... c5 2. Nf3 e5')), /variation starts with \( and never ends/);
  });

  test('accepts the starting position in the FEN header', () => {
    assert.equal(sans('[FEN "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"]\n\n1. e4'), 'e4');
  });

  test('refuses games that are far too long', () => {
    const dance = Array.from({ length: 80 }, () => 'Nf3 Nf6 Ng1 Ng8').join(' ');
    assert.match(complaint(() => readGame(dance)), /too long\. Up to 150 moves/);
  });

  test('is done with a text of any length in a moment', () => {
    const started = performance.now();
    assert.match(complaint(() => readGame('Nf3 Nf6 Ng1 Ng8 '.repeat(100_000))), /too long/);
    for (const sign of ['<', 'x', '\\"', ' ']) assert.equal(sans(`[White "${sign.repeat(100_000)}"] 1. e4 e5`), 'e4 e5');
    for (const sign of ['n', '(', '[', 'n/']) assert.match(complaint(() => readGame(sign.repeat(100_000))), /no moves|single position/);
    // Less than 200 on a laptop. Tests also run on busy build machines.
    assert.ok(performance.now() - started < 2000);
  });
});

describe('a game from UCI moves', () => {
  test('is the same game', () => {
    const game = readGame('1. e4 d5 2. exd5 c6 3. dxc6 Nf6 4. cxb7 Nd5 5. bxa8=N');
    assert.deepEqual(fromMoves(game.moves.map((move) => move.uci)).moves, game.moves);
  });

  test('names a move that is not possible', () => {
    assert.match(complaint(() => fromMoves(['e2e4', 'e2e4'])), /^Move 1 for Black, e2e4, is not possible/);
    assert.match(complaint(() => fromMoves(['hello'])), /^Move 1 for White, hello, is not possible/);
    assert.match(complaint(() => fromMoves([])), /no moves/);
  });
});
