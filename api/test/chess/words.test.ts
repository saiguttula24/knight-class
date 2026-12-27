import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { describeMove, readMove } from '../../src/chess';

const say = (fen: string, uci: string): string => describeMove(fen, uci).text;

describe('a move in words', () => {
  const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const italian = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
  const middle = 'r3k2r/pPp2ppp/8/2pPp3/8/N1B5/PPP2PPP/R3KN1R w KQkq c6 0 12';

  test('says where a piece goes and what it takes', () => {
    assert.equal(say(start, 'g1f3'), 'The knight goes to f3.');
    assert.equal(say(start, 'e2e4'), 'The pawn goes to e4.');
    assert.equal(say(italian, 'f3e5'), 'The knight takes the pawn on e5.');
  });

  test('names the first square if another piece could make the move', () => {
    assert.equal(say(middle, 'd5d6'), 'The pawn goes to d6.');
    assert.equal(say('4k3/8/8/8/8/5N2/8/1N2K3 w - - 0 1', 'b1d2'), 'The knight on b1 goes to d2.');
    assert.equal(say(middle, 'b7a8q'), 'The pawn on b7 takes the rook on a8 and becomes a queen with check.');
  });

  test('explains castling, en passant and promotion', () => {
    assert.equal(say(italian, 'e1g1'), 'White castles kingside: the king goes to g1 and the rook to f1.');
    assert.equal(say('r3k3/8/8/8/8/8/8/4K3 b q - 0 1', 'e8c8'), 'Black castles queenside: the king goes to c8 and the rook to d8.');
    assert.equal(say(middle, 'd5c6'), 'The pawn on d5 takes the pawn on c5 in passing (en passant) and lands on c6.');
    assert.equal(say('8/P5k1/8/8/8/8/6K1/8 w - - 0 1', 'a7a8n'), 'The pawn goes to a8 and becomes a knight.');
  });

  test('says when it is check, checkmate or stalemate', () => {
    assert.equal(say(italian, 'c4f7'), 'The bishop takes the pawn on f7 with check.');
    assert.equal(say('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', 'd1d8'), 'The rook goes to d8. Checkmate.');
    assert.equal(say('7k/8/6K1/8/8/8/8/5Q2 w - - 0 1', 'f1f7'), 'The queen goes to f7. Stalemate, so the game is a draw.');
  });
});

describe('reading a move that somebody typed', () => {
  const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
  const read = (texts: string[], position = fen) => texts.map((text) => readMove(position, text));

  test('takes notation in every common form', () => {
    assert.deepEqual(read(['Nxe5', 'nxe5', 'f3e5', 'F3-E5', 'Nf3xe5', 'Nxe5!?']), Array(6).fill('f3e5'));
    assert.deepEqual(read(['d4', 'D4', 'd2-d4', 'd2 d4', 'bb5', 'Bf1-b5']), ['d2d4', 'd2d4', 'd2d4', 'd2d4', 'f1b5', 'f1b5']);
  });

  test('takes simple words', () => {
    const same = ['knight takes e5', 'Knight takes the pawn on e5.', 'the horse takes on e5', 'why not take the pawn on e5?', 'Can the pawn on e5 be taken by the knight?', 'Why can I not just take the pawn with the knight?'];
    assert.deepEqual(read(same), Array(6).fill('f3e5'));
    assert.deepEqual(read(['bishop to b5', 'bishop b5', 'move the pawn to d4', 'rook to g1']), ['f1b5', 'f1b5', 'd2d4', 'h1g1']);
  });

  test('knows castling and promotion', () => {
    const castle = 'r3k2r/8/8/8/8/8/1p6/4K3 b kq - 0 1';
    assert.deepEqual(read(['castle', '0-0', 'castle long', 'castle queenside', 'b1', 'b1=N', 'pawn to b1'], castle), [undefined, 'e8g8', 'e8c8', 'e8c8', 'b2b1q', 'b2b1n', 'b2b1q']);
  });

  test('prefers the pawn for a small b and the bishop for a big one', () => {
    const both = '4k3/8/8/8/8/2p5/1P1B4/4K3 w - - 0 1';
    assert.deepEqual(read(['bxc3', 'Bxc3', 'take the pawn', 'take on c3 with the bishop'], both), ['b2c3', 'd2c3', undefined, 'd2c3']);
  });

  test('gives no answer if the text is not clear or the move is not legal', () => {
    assert.deepEqual(read(['what is a fork?', 'What does the knight on f3 do?', 'Is my king safe?', 'Nc3 or Bb5?', 'queen', 'Qh5', 'e5', '', 'knight', 'take the queen']), Array(10).fill(undefined));
  });
});
