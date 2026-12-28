import { fromMoves } from '../../../../api/src/chess';
import { firstKing, famousKings, kingOfTheDay, type PackedKing } from './ours';
import { pack } from './pack';
import { lostGame, missedMate } from './samples';

const packed = (id: string): PackedKing => ({
  id,
  game: lostGame(`ours:${id}`, { from: 'ours' }),
  point: pack(missedMate),
});
const serve = (files: Record<string, PackedKing[]>) =>
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (address) => {
    const file = files[String(address)];
    return file ? Response.json(file) : new Response('', { status: 404 });
  });

describe('our kings', () => {
  afterEach(() => vi.restoreAllMocks());

  it('start with one that a single move wins back', () => {
    const { game, point } = firstKing();
    const move = fromMoves(game.moves).moves[point.ply - 1];
    expect(move.color).toBe(game.side);
    expect(point.facts!.move.san).toBe(move.san);
    expect(point.best.score).toEqual({ mate: game.side === 'white' ? 1 : -1 });
  });

  it('have one for every day, the same for everybody, and start again after the last one', async () => {
    serve({ '/kings/daily.json': ['a', 'b', 'c'].map(packed) });
    const days = ['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-26'];
    const kings = await Promise.all(days.map(kingOfTheDay));
    expect(kings.map(({ id }) => id)).toEqual(['a', 'b', 'c', 'a', 'c']);
    expect(kings[0].point).toEqual(missedMate);
  });

  it('do not know a day that is not in the calendar', async () => {
    serve({ '/kings/daily.json': [packed('a')] });
    for (const day of ['', 'today', '2026-13-01']) {
      await expect(kingOfTheDay(day)).rejects.toThrow('There is no such day');
    }
  });

  it('say what to do if they cannot be loaded', async () => {
    serve({});
    await expect(famousKings()).rejects.toThrow('Check your connection and try again.');
  });
});
