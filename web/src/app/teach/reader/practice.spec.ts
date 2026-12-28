import { fromMoves } from '../../../../../api/src/chess';
import { practiceGames } from './practice';

describe('the games of the practice player', () => {
  it('are twelve different ones, played with both colors', async () => {
    const games = await practiceGames();
    expect(games).toHaveLength(12);
    expect(new Set(games.map(({ id }) => id)).size).toBe(12);
    expect(new Set(games.map(({ moves }) => moves.slice(0, 8).join())).size).toBeGreaterThan(8);
    expect(new Set(games.map(({ side }) => side)).size).toBe(2);
  });

  it('follow the rules and end as they say', async () => {
    for (const { moves, side, result, ending } of await practiceGames()) {
      const last = fromMoves(moves).moves.at(-1)!;
      expect(last.san.endsWith('#')).toBe(ending === 'mate');
      if (ending === 'mate') expect(result).toBe(last.color === side ? 'won' : 'lost');
      expect(ending === 'draw').toBe(result === 'drawn');
    }
  });
});
