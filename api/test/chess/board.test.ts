import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Chess } from 'chess.js';
import { readGame } from '../../src/chess';
import { bestExchange, boardOf, canMove, checkers, movesFrom, nameOf, squareOf, squaresOf } from '../../src/chess/board';
import { mateInOne, piecesInDanger, whyInDanger } from '../../src/chess/danger';
import { toStep } from '../../src/chess/study';
import { SAMPLES } from './samples';

describe('the small board', () => {
  test('knows the same legal moves as chess.js in every position of the sample games', () => {
    for (const fen of SAMPLES.flatMap(({ moves }) => readGame(moves).moves.map(({ after }) => after))) {
      const chess = new Chess(fen);
      const side = chess.turn() === 'w' ? 'white' : 'black';
      const board = boardOf(fen);
      const expected = chess.moves({ verbose: true })
        .filter((move) => !move.isEnPassant() && !move.isKingsideCastle() && !move.isQueensideCastle())
        .map(({ from, to }) => `${from}${to}`);
      const found = squaresOf(board, side).flatMap((from) => movesFrom(board, from).map((to) => `${nameOf(from)}${nameOf(to)}`));
      assert.deepEqual(found.sort(), [...new Set(expected)].sort(), fen);
      assert.deepEqual([checkers(board, side).length > 0, canMove(board, side)], [chess.isCheck(), expected.length > 0]);
    }
  });

  test('follows every move like chess.js, with castling, en passant and promotion', () => {
    const special = ['1. e4 a6 2. e5 d5 3. exd6 Qxd6 4. Nf3 Nc6 5. Be2 Bg4 6. O-O O-O-O', '1. h4 g5 2. hxg5 h6 3. gxh6 Nf6 4. h7 Ng8 5. hxg8=N'];
    for (const move of [...special, ...SAMPLES.map(({ moves }) => moves)].flatMap((moves) => readGame(moves).moves)) {
      assert.deepEqual(toStep({ ...move, text: '' }).after, boardOf(move.after), move.san);
    }
  });

  test('counts an exchange to the end', () => {
    const exchange = (fen: string, square: string, by: 'white' | 'black') => bestExchange(boardOf(fen), squareOf(square), by);
    assert.equal(exchange('4k3/8/8/3p4/8/8/8/3RK3 w - - 0 1', 'd5', 'white'), 1);
    assert.equal(exchange('4k3/8/4p3/3p4/8/8/8/3RK3 w - - 0 1', 'd5', 'white'), 0);
    assert.equal(exchange('4k3/8/4p3/3n4/8/8/3R4/3RK3 w - - 0 1', 'd5', 'white'), 0);
    assert.equal(exchange('4k3/8/4p3/3n4/2P5/8/8/4K3 w - - 0 1', 'd5', 'white'), 2);
  });

  test('knows that a pinned piece cannot take back', () => {
    const board = boardOf('4k3/4b3/5n2/6B1/8/8/4Q3/4K3 w - - 0 1');
    assert.equal(bestExchange(board, squareOf('f6'), 'white'), 3);
    assert.equal(whyInDanger(board, squareOf('f6'), 'black'), "is attacked by White's bishop on g5, and nothing can take back");
  });

  test('counts a rook behind a rook', () => {
    const board = boardOf('3rk3/8/8/3n4/8/8/3R4/3RK3 w - - 0 1');
    assert.deepEqual(piecesInDanger(board, 'black').map(nameOf), ['d5']);
    assert.equal(whyInDanger(board, squareOf('d5'), 'white'), 'is attacked twice and protected only once');
  });

  test('sees a checkmate in one move for the side that would move', () => {
    const scholar = 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3';
    assert.equal(mateInOne(scholar, 'white')?.san, 'Qxf7#');
    assert.equal(mateInOne(scholar, 'black'), undefined);
  });
});
