import { GameBoard } from './game-board';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('a game on the board', () => {
  it('plays moves and remembers them', () => {
    const board = new GameBoard(['e2e4', 'e7e5']);
    expect(board.toMove).toBe('white');
    const move = board.play('g1f3');
    expect(move).toMatchObject({ ply: 3, color: 'white', san: 'Nf3', uci: 'g1f3' });
    expect(board.moves.map(({ san }) => san)).toEqual(['e4', 'e5', 'Nf3']);
    expect(board.fen).toBe(move?.after);
  });

  it('refuses a move that is not possible, and nothing changes', () => {
    const board = new GameBoard([]);
    expect(board.play('e2e5')).toBeUndefined();
    expect(board.play('nonsense')).toBeUndefined();
    expect([board.fen, board.moves]).toEqual([START, []]);
  });

  it('takes a move back', () => {
    const board = new GameBoard(['e2e4']);
    board.takeBack();
    expect([board.fen, board.moves]).toEqual([START, []]);
  });

  it('begins with any position', () => {
    const board = new GameBoard([], '4k3/P7/8/8/8/8/8/4K3 w - - 0 1');
    expect(board.play('a7a8q')).toMatchObject({ ply: 1, san: 'a8=Q+' });
    expect(board.toMove).toBe('black');
  });

  it('knows how the rules end a game', () => {
    expect(new GameBoard('f2f3 e7e5 g2g4 d8h4'.split(' ')).end).toBe('mate');
    expect(new GameBoard([], '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').end).toBe('stalemate');
    expect(new GameBoard([], '7k/8/6K1/8/8/8/8/8 b - - 0 1').end).toBe('few-pieces');
    expect(new GameBoard([], '7k/5R2/6K1/8/8/8/8/8 b - - 100 90').end).toBe('fifty-moves');
    expect(new GameBoard([]).end).toBeUndefined();
  });

  it('knows that a position was on the board twice before', () => {
    const board = new GameBoard('g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1'.split(' '));
    expect(board.end).toBeUndefined();
    board.play('f6g8');
    expect(board.end).toBe('repetition');
    board.takeBack();
    expect(board.end).toBeUndefined();
  });

  it('can forget that, and still knows the moves', () => {
    const board = new GameBoard('g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1'.split(' '));
    board.beginAnew();
    expect(board.play('f6g8')).toMatchObject({ ply: 8, color: 'black' });
    expect(board.end).toBeUndefined();
  });
});
