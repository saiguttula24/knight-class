import { fromMoves } from '../../../../api/src/chess';
import type { PlayedGame } from '../games/game';
import { fromLink, toLink } from './link';

/** Both sides castle, a pawn is taken in passing, and a pawn becomes a rook. */
const EVERY_KIND_OF_MOVE = (
  'e2e4 d7d5 e4e5 f7f5 e5f6 b8c6 f6g7 c8e6 g1f3 d8d7 f1e2 e8c8 e1g1 g8f6 g7h8r f6e4 ' +
  'd2d3 e4d6 h8h7 f8g7'
).split(' ');
const SCHOLARS_MATE = 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5f7'.split(' ');

const lost = (changes: Partial<PlayedGame> = {}): PlayedGame => ({
  id: 'lichess:aB3dE6gH',
  from: 'lichess',
  url: 'https://lichess.org/aB3dE6gH/black',
  side: 'black',
  opponent: 'RookieRon',
  myRating: 1391,
  opponentRating: 1420,
  moves: EVERY_KIND_OF_MOVE,
  result: 'lost',
  ending: 'resigned',
  speed: 'rapid',
  playedAt: Date.UTC(2026, 11, 20),
  ...changes,
});

describe('a link to a king', () => {
  it('has the moves up to the one that lost the game, the side, the result and the rating of the opponent', () => {
    const games = [
      lost(),
      lost({ opponentRating: undefined }),
      lost({ opponentRating: 9999 }),
      lost({ result: 'drawn' }),
      lost({ result: 'won' }),
    ];
    for (const { side, result, opponentRating, moves } of games) {
      const game = { side, result, opponentRating, moves: moves.slice(0, 16) };
      expect(fromLink(toLink(lost(game), 16))).toMatchObject({ game, ply: 16 });
    }
    expect(fromLink(toLink(lost({ side: 'white' }), 15))).toMatchObject({
      game: { side: 'white' },
      ply: 15,
    });
  });

  it('knows castling, a pawn taken in passing and a new piece', () => {
    const { game } = fromLink(toLink(lost(), 20))!;
    expect(game.moves).toEqual(EVERY_KIND_OF_MOVE);
    const written = fromMoves(game.moves).moves.map(({ san }) => san);
    expect(written).toEqual(expect.arrayContaining(['O-O', 'O-O-O', 'exf6', 'gxh8=R']));
  });

  it('knows that the move was never played, because the time was over or somebody gave up', () => {
    const { game, ply } = fromLink(toLink(lost({ side: 'white', ending: 'time' }), 21))!;
    expect([game.moves.length, ply]).toEqual([20, 21]);
  });

  it('names nobody, and does not say where and when it was played', () => {
    const { game } = fromLink(toLink(lost(), 16))!;
    expect(game).toMatchObject({ opponent: '', from: 'pasted' });
    for (const key of ['url', 'myRating', 'speed', 'playedAt']) {
      expect(game).not.toHaveProperty(key);
    }
  });

  it('is short and has only letters and digits', () => {
    const code = toLink(lost(), 20);
    expect(code).toMatch(/^[0-9A-Za-z]{1,22}$/);
  });

  it('leads to the same king for everybody, and another move leads to another one', () => {
    const idOf = (ply: number) => fromLink(toLink(lost(), ply))!.game.id;
    expect(idOf(16)).toBe(idOf(16));
    expect(idOf(16)).not.toBe(idOf(18));
  });
});

describe('a broken link', () => {
  const code = toLink(lost(), 20);
  const signs = [...'0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'];
  const expectAllBroken = (codes: string[]) =>
    expect(codes.filter((one) => fromLink(one))).toEqual([]);

  it('is noticed if one sign is wrong', () => {
    expectAllBroken(
      [...code].flatMap((right, at) =>
        signs
          .filter((sign) => sign !== right)
          .map((sign) => code.slice(0, at) + sign + code.slice(at + 1)),
      ),
    );
  });

  it('is noticed if two neighbors have changed places', () => {
    const swaps = [...code]
      .slice(1)
      .map((sign, at) => code.slice(0, at) + sign + code[at] + code.slice(at + 2));
    expectAllBroken(swaps.filter((swapped) => swapped !== code));
  });

  it('is noticed if the end is missing, or if it is something else', () => {
    expectAllBroken([...code].map((_, at) => code.slice(0, at)));
    expectAllBroken([` ${code}`, `${code}.`, code + code, code.toLowerCase(), 'opera-1858']);
    expectAllBroken(['0'.repeat(400), 'z'.repeat(400), 'z'.repeat(100_000)]);
  });

  it('is noticed if the game was over already', () => {
    const mate = lost({ moves: SCHOLARS_MATE });
    expect(fromLink(toLink(mate, 6))).toBeDefined();
    expect(fromLink(toLink(mate, 8))).toBeUndefined();
  });
});
