import { fromMoves } from '../../../../api/src/chess';
import type { PlayedGame } from '../games/game';
import type { RescueState } from '../rescue/rescue';
import { drawRescue, filmLastMove, filmRewind, markCheck } from './pictures';

const MOVES = ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5e5', 'c6e5', 'd2d4', 'e5c4'];
const { moves } = fromMoves(MOVES);
const game: PlayedGame = {
  id: 'pasted:a',
  from: 'pasted',
  side: 'white',
  opponent: '',
  moves: MOVES,
  result: 'lost',
  ending: 'resigned',
};
const start = { side: 'white' as const, played: moves[6], mark: '??' as const };
const state = (more: Partial<RescueState> = {}): RescueState => ({
  phase: 'your-move',
  fen: moves[6].before,
  good: 0,
  goal: 3,
  chance: 100,
  ...more,
});

describe('the board during a rescue', () => {
  it('shows the move of the game until the first good move', () => {
    expect(drawRescue(state(), start)).toMatchObject({
      movable: 'white',
      arrows: [{ from: 'h5', to: 'e5', kind: 'played' }],
      marks: [{ square: 'e5', sign: '??' }],
    });
    expect(drawRescue(state({ good: 1 }), start).arrows).toEqual([]);
  });

  it('leads the hand when the visitor asks for the move', () => {
    const view = drawRescue(
      state({ help: { level: 3, text: '', square: 'h5', uci: 'h5f7' } }),
      start,
    );
    expect(view.guide).toBe('h5f7');
    expect(view.arrows).toEqual([{ from: 'h5', to: 'f7', kind: 'better' }]);
  });

  it('gives the board back after a bad move, with the move still marked', () => {
    const [own, reply] = [moves[6], moves[7]].map((move) => ({ ...move, text: '' }));
    const answer = {
      kind: 'tried' as const,
      moves: [own, reply],
      score: { cp: -900 },
      chance: 4,
      ideas: [],
    };
    const view = drawRescue(
      state({
        phase: 'stopped',
        fen: reply.after,
        stop: { san: 'Qxe5+', uci: 'h5e5', isFromGame: true, answer, text: '' },
      }),
      start,
    );
    expect(view).toMatchObject({
      fen: moves[6].before,
      movable: 'white',
      marks: [{ square: 'e5', sign: '?' }],
    });
  });

  it('belongs to nobody while the engine thinks', () => {
    expect(drawRescue(state({ phase: 'answering' }), start).movable).toBeNull();
  });

  it('marks a king in check', () => {
    expect(markCheck(moves[6].after)).toEqual([{ square: 'e8', sign: '+' }]);
    expect(markCheck(moves[5].after)).toEqual([]);
  });
});

describe('the way back to the turning point', () => {
  it('begins at the end of the game and goes back move by move', () => {
    const film = filmRewind(game, 7);
    expect(film.map(({ view }) => view.fen)).toEqual([
      moves[9].after,
      moves[8].after,
      moves[7].after,
      moves[6].after,
    ]);
  });

  it('takes bigger steps in a long game, so that nobody waits', () => {
    const [there, back] = [
      ['g1f3', 'g8f6'],
      ['f3g1', 'f6g8'],
    ];
    const long = {
      ...game,
      moves: Array.from({ length: 50 }, (_, index) => (index % 2 ? back : there)).flat(),
    };
    const film = filmRewind(long, 1);
    expect(film.length).toBeLessThanOrEqual(15);
    expect(film.reduce((sum, { time }) => sum + time, 0)).toBeLessThan(1500);
  });
});

describe('the way to every other board', () => {
  it('begins right before the last move of the opponent', () => {
    expect(filmLastMove(game, 7).map(({ view }) => view.fen)).toEqual([moves[5].before]);
  });

  it('has nothing to show if there was no move yet', () => {
    expect(filmLastMove(game, 1)).toEqual([]);
  });
});
