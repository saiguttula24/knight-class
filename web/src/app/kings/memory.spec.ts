import { NOTHING, read, write, type Memory } from './memory';
import { keptKing, lostGame } from './samples';

const memory: Memory = {
  players: [{ site: 'lichess', name: 'Mira_Lund', seen: ['lichess:1'], newest: 5, askedAt: 6 }],
  kings: [keptKing('lichess:1'), keptKing('lichess:2', { wonBackAt: 7, remembered: 2 })],
  spares: [lostGame('lichess:3', { result: 'drawn' })],
};
const readWith = (changes: object) => read(JSON.stringify({ version: 1, ...memory, ...changes }));

describe('what the browser has stored', () => {
  it('comes out as it went in', () => {
    expect(read(write(memory))).toEqual(memory);
  });

  it('has room for a hundred kings', () => {
    const game = lostGame('lichess:12345678', { moves: Array(90).fill('g1f3') });
    const kings = Array.from({ length: 100 }, () => keptKing('', { game }));
    // Browsers have room for five million characters, and some only for half of that.
    expect(write({ ...memory, kings }).length).toBeLessThan(250_000);
  });

  it('is nothing at all if it is broken or from another version', () => {
    const whole = write(memory);
    const broken = [null, '', 'null', '[]', '7', whole.slice(0, -1), whole.replace(':1,', ':2,')];
    for (const stored of broken) expect(read(stored)).toBe(NOTHING);
    expect(readWith({ players: null, kings: 7, spares: {} })).toEqual(NOTHING);
  });

  it('loses a broken king and keeps the others', () => {
    const [good] = memory.kings;
    const { game, point } = good;
    const broken = [
      null,
      'a king',
      {},
      { ...good, game: undefined },
      { ...good, game: { ...game, id: '' } },
      { ...good, game: { ...game, moves: [] } },
      { ...good, game: { ...game, moves: ['Nf3'] } },
      { ...good, game: { ...game, side: 'green' } },
      { ...good, look: 'nothing' },
      { ...good, remembered: '1' },
      { ...good, date: null },
      { ...good, point: undefined },
      { ...good, point: { ...point, ply: 40 } },
      { ...good, point: { ...point, ply: 8 } },
      { ...good, point: { ...point, best: {} } },
      { ...good, point: { ...point, best: { ...point!.best, score: { cp: '900' } } } },
      { ...good, point: { ...point, chanceBefore: null } },
      { ...good, point: { ...point, kind: 'unlucky' } },
      { ...good, game: { ...game, opponentRating: 1420.5 } },
      { ...good, game: { ...game, playedAt: 'yesterday' } },
      { ...good, point: { ...point, facts: { fen: 'x', played: {}, better: {} } } },
    ];
    expect(readWith({ kings: [...broken, good] }).kings).toEqual([good]);
    const { point: none, ...stands } = memory.kings[1];
    expect(readWith({ kings: [stands] }).kings).toEqual([stands]);
    expect(readWith({ spares: [{ ...game, result: 'lots' }, game] }).spares).toEqual([game]);
    const strangers = [
      { site: 'fics', name: 'Mira' },
      { site: 'lichess' },
      { ...memory.players[0], newest: 'yesterday' },
      { ...memory.players[0], newest: 9e15 },
    ];
    expect(readWith({ players: [...strangers, ...memory.players] }).players).toEqual(
      memory.players,
    );
  });
});
