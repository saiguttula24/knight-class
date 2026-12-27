import { Chess } from 'chess.js';
import { follow } from './placement';

/** Plays the moves and tells where the piece ends up that stood on a square in the first position. */
function wayOf(square: string, fen: string, ...moves: string[]): string | undefined {
  const chess = new Chess(fen);
  let pieces = follow([], fen);
  const id = pieces.find((piece) => piece.square === square)!.id;
  for (const move of moves) {
    chess.move(move);
    pieces = follow(pieces, chess.fen());
  }
  return pieces.find((piece) => piece.id === id)?.square;
}

const START = new Chess().fen();

describe('follow', () => {
  it('keeps the identity of a piece that moves', () => {
    expect(wayOf('g1', START, 'Nf3', 'd5', 'Ne5')).toBe('e5');
    expect(wayOf('d2', START, 'Nf3', 'd5', 'Ne5')).toBe('d2');
  });

  it('moves king and rook when castling', () => {
    const fen = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';
    expect(wayOf('e1', fen, 'O-O')).toBe('g1');
    expect(wayOf('h1', fen, 'O-O')).toBe('f1');
    expect(wayOf('a1', fen, 'O-O')).toBe('a1');
    expect(wayOf('a1', fen, 'O-O-O')).toBe('d1');
  });

  it('takes the captured piece away, also in passing', () => {
    const fen = '4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1';
    expect(wayOf('d7', fen, 'd5', 'exd6')).toBeUndefined();
    expect(wayOf('e5', fen, 'd5', 'exd6')).toBe('d6');
  });

  it('turns a pawn into its new piece, and back', () => {
    const [before, after] = ['3r3k/4P3/8/8/8/8/8/K7 w - - 0 1', '3Q3k/8/8/8/8/8/8/K7 b - - 0 1'];
    const pawn = follow([], before).find(({ letter }) => letter === 'p')!;
    const queen = follow(follow([], before), after).find(({ letter }) => letter === 'q');
    expect(queen).toMatchObject({ id: pawn.id, square: 'd8' });
    const back = follow(follow(follow([], before), after), before);
    expect(back.find(({ letter }) => letter === 'p')).toMatchObject({ id: pawn.id, square: 'e7' });
  });

  it('shows every piece exactly once after a jump to another position', () => {
    const other = 'r1bq1rk1/pp2bppp/2n1pn2/2pp4/3P1B2/2PBPN2/PP1N1PPP/R2QK2R b KQ - 0 8';
    const pieces = follow(follow([], START), other);
    expect(new Set(pieces.map(({ id }) => id)).size).toBe(pieces.length);
    expect(pieces.map(({ square }) => square).sort()).toEqual(
      follow([], other)
        .map(({ square }) => square)
        .sort(),
    );
  });
});
