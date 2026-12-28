import { readGame } from '../../../../api/src/chess';
import { games } from '../../../../api/src/recorded/games';
import { toUci } from './moves';

/** Both sides castle and take en passant */
const CASTLING =
  'f4 c6 d3 h5 f5 d6 Nf3 h4 d4 Qd7 a3 Na6 e3 Nb4 Bd3 Nxd3+ Qxd3 b6 O-O Ba6 Rf2 O-O-O Rf1 g5 fxg6 b5 g4 hxg3';
/** Pawns become a queen, a knight, a bishop and a rook */
const PROMOTIONS =
  'e4 b5 d3 g5 e5 Nf6 exf6 d5 fxe7 d4 exf8=Q+ Rxf8 g4 h5 gxh5 c6 a3 f5 b4 c5 c3 dxc3 f3 g4 bxc5 gxf3 c6 a5 a4 c2 axb5 cxd1=N c7 f2+ Kd2 fxg1=B cxb8=R';

const after = (moves: string, next: string) => toUci(`${moves} ${next}`.split(' '))?.at(-1);

describe('toUci', () => {
  it.each([
    ['castling and en passant', CASTLING],
    ['promotions', PROMOTIONS],
    ...games.map(({ id, pgn }) => [id, pgn]),
  ])('reads %s like chess.js', (_, game) => {
    const { moves } = readGame(game);

    expect(toUci(moves.map(({ san }) => san))).toEqual(moves.map(({ uci }) => uci));
  });

  it('takes en passant only right away', () => {
    const jump = 'e4 a6 e5 Nc6 Nf3 d5';
    expect(after(jump, 'exd6 cxd6')).toBe('c7d6');
    expect(after(`${jump} h3 h6`, 'exd6')).toBeUndefined();
  });

  it('knows which of two knights is meant if the other one is pinned', () => {
    const pinned = 'e4 e5 Nc3 Bb4 d3 Nc6 a3 h6';
    expect(after(pinned, 'Ne2')).toBe('g1e2');
    expect(after(pinned.replace('d3', 'h3'), 'Ne2')).toBeUndefined();
  });

  it('castles only if nothing speaks against it', () => {
    const ready = 'e4 e5 Nf3 Nc6 Bc4 Bc5';
    expect(after(ready, 'h3 h6 O-O')).toBe('e1g1');
    expect(after(ready, 'h3 h6 O-O-O')).toBeUndefined();
    expect(after(ready, 'Rg1 h6 Rh1 a6 O-O')).toBeUndefined();
    expect(after(ready, 'd3 Bxf2+ Ke2 a6 Ke1 b6 O-O')).toBeUndefined();
    expect(after(ready, 'd3 b6 Nh4 Ba6 f4 exf4 Qf3 Bxc4 h3 Bxd3 O-O')).toBeUndefined();
  });

  it('wants to know what a pawn becomes', () => {
    const race = 'h4 g5 hxg5 h6 gxh6 Nf6 h7 Ng8';
    expect(after(race, 'hxg8=N')).toBe('h7g8n');
    expect(after(race, 'hxg8')).toBeUndefined();
    expect(after(race, 'Nf3=Q')).toBeUndefined();
  });

  it.each(['Nf6', 'Kd1', 'e5', 'Qh5', '', 'hello', 'e9'])(
    'refuses %j where it is not possible',
    (move) => {
      expect(after('e4 e5 Nf3 Nc6 Bc4 Bc5 d3 h6', move)).toBeUndefined();
    },
  );

  it('ends with the mate', () => {
    expect(after('a3 a6 b3 b6 e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#', 'a5')).toBeUndefined();
  });

  it('takes games of at least 8 and at most 300 half-moves', () => {
    const dance = (plies: number) =>
      Array.from({ length: plies }, (_, ply) => ['Nf3', 'Nf6', 'Ng1', 'Ng8'][ply % 4]);

    expect([7, 8, 300, 301].map((plies) => toUci(dance(plies))?.length)).toEqual([
      undefined,
      8,
      300,
      undefined,
    ]);
  });
});
