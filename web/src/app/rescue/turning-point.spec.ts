import { chanceToWin, readGame } from '../../../../api/src/chess';
import { getExample } from '../../../../api/src/recorded';
import type { PlayedGame } from '../games/game';
import { findTurningPoint, lookAtMove, type Look } from './turning-point';

const LOST: PlayedGame = {
  id: 'pasted:1',
  from: 'pasted',
  side: 'white',
  opponent: '',
  moves: [],
  result: 'lost',
  ending: 'resigned',
};
const { signal } = new AbortController();

const DEEP = 16;
/** The knights go out and home again, so everybody can make as many moves as a test needs. */
const SHUFFLE = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];
const scoreFor = (chance: number) => ({ cp: Math.log(chance / (100 - chance)) / 0.00368208 });
const read = (chances: string) => chances.split(/,? /).map(Number);

/**
 * A lost game with White as the visitor. '50 48, 85 45, 45' are the chances to win before and after every own move, and
 * at the end only the one before a move that was not played any more. `deep` has what the engine finds out about some
 * positions when it looks longer.
 */
function made(chances: string, deep: Record<number, number> = {}) {
  const seen = read(chances);
  const game = { ...LOST, moves: seen.slice(1).map((_, index) => SHUFFLE[index % 4]) };
  const looks: { index: number; isDeep: boolean }[] = [];
  const look: Look = async (fen, { depth }) => {
    const [, toMove, , , , number] = fen.split(' ');
    const index = 2 * (Number(number) - 1) + (toMove === 'b' ? 1 : 0);
    const isDeep = depth >= DEEP;
    looks.push({ index, isDeep });
    const chance = (isDeep ? deep[index] : undefined) ?? seen[index];
    return { score: scoreFor(chance), line: [toMove === 'w' ? 'a2a3' : 'a7a6'], depth };
  };
  const find = (changes: Partial<PlayedGame> = {}) =>
    findTurningPoint({ ...game, ...changes }, look, { signal });
  /** Which own move it is, 1 for the first one, and the kind */
  const place = async (changes?: Partial<PlayedGame>) => {
    const point = await find(changes);
    return point && [(point.ply + 1) / 2, point.kind];
  };
  return { game, find, place, look, looks };
}

describe('the turning point', () => {
  it('is the last move that gave a win away', async () => {
    expect(await made('50 50, 85 45, 90 55, 60 52, 52 45, 45 30').place()).toEqual([3, 'winning']);
  });

  it('is a win that was given away, also if a bigger mistake came later in an open game', async () => {
    expect(await made('50 50, 90 60, 60 25, 30 10').place()).toEqual([2, 'winning']);
  });

  it('is a much bigger mistake in an open game if only a small part of the win was gone before', async () => {
    expect(await made('50 50, 81 69, 69 66, 60 8, 8 2').place()).toEqual([4, 'open']);
  });

  it('is the most expensive mistake in an open game if the visitor was never winning', async () => {
    expect(await made('50 50, 70 45, 60 35, 38 10').place()).toEqual([3, 'open']);
  });

  it('is no mistake that the opponent has not used', async () => {
    expect(await made('50 50, 88 10, 86 40, 38 30').place()).toEqual([3, 'winning']);
  });

  it('is no mistake if the visitor stood even better later on', async () => {
    expect(await made('50 12, 12 12, 78 55, 55 45, 45 30').place()).toEqual([3, 'winning']);
  });

  it('is rather a win that was given away than a mistake in an open game that cost a little more', async () => {
    expect(await made('50 50, 85 52, 52 14, 12 5').place()).toEqual([2, 'winning']);
  });

  it('has both positions around the move from a deep look, and says what happened', async () => {
    const { find, looks } = made('50 50, 85 45, 45 40');
    const point = (await find())!;
    expect(point).toMatchObject({ ply: 3, best: { line: ['a2a3'], depth: DEEP } });
    expect(point.chanceBefore).toBeCloseTo(85);
    expect(point.chanceAfter).toBeCloseTo(45);
    expect(point.facts).toMatchObject({ ply: 3, mark: '??', move: { san: 'Ng1' } });
    expect(point.words?.problem).not.toBe('');
    expect(looks.filter(({ isDeep }) => isDeep).map(({ index }) => index)).toEqual([2, 3]);
  });

  it('is found from the end, without a look at the beginning of a long game', async () => {
    const { find, looks } = made(`${'50 50, '.repeat(40)}85 45, 45 40`);
    expect(await find()).toMatchObject({ kind: 'winning' });
    expect(looks.length).toBeLessThan(8);
  });

  it('is an earlier one if a deep look clears the last one', async () => {
    const chances = '50 50, 95 72, 80 50, 48 30';
    expect(await made(chances).place()).toEqual([3, 'winning']);
    expect(await made(chances, { 4: 60, 5: 55 }).place()).toEqual([2, 'winning']);
  });

  it('is a later one if a deep look shows that the win was still there', async () => {
    const chances = '50 50, 90 78, 62 30, 28 20';
    expect(await made(chances).place()).toEqual([2, 'winning']);
    expect(await made(chances, { 4: 82 }).place()).toEqual([3, 'winning']);
  });

  it('is not a small slip without a reason if there is something clearer', async () => {
    expect(await made('50 50, 90 50, 78 64, 64 38').place()).toEqual([2, 'winning']);
    expect(await made('50 50, 60 48, 48 39, 39 12').place()).toEqual([4, 'slow']);
    expect(await made('50 50, 80 66, 66 60').place()).toEqual([2, 'winning']);
  });

  describe('of a game that slipped away', () => {
    it('is the last moment when the visitor was winning, even if that move was harmless', async () => {
      const point = await made('80 79, 78 76, 72 65, 61 53, 50 42, 38 30, 26 18').find();
      expect(point).toMatchObject({ ply: 3, kind: 'slow' });
      expect([point!.facts, point!.words]).toEqual([undefined, undefined]);
    });

    it('is the biggest mistake on the way down if the visitor was never winning', async () => {
      const { place } = made('50 49, 48 41, 39 33, 32 19, 18 12, 11 5');
      expect(await place()).toEqual([4, 'slow']);
    });

    it('is the last moment when the game was open, if every mistake was tiny or came too late', async () => {
      const { place } = made('50 49, 48 44, 42 38, 37 33, 32 28, 27 23, 22 6');
      expect(await place()).toEqual([3, 'slow']);
    });
  });

  describe('of a game that ended too early', () => {
    it('is the end, if the visitor gave up in a position that was fine', async () => {
      const { find } = made('50 50, 55 52, 60');
      const point = (await find())!;
      expect(point).toMatchObject({ ply: 5, kind: 'open' });
      expect([point.facts, point.words]).toEqual([undefined, undefined]);
      expect(await find({ ending: 'left' })).toEqual(point);
      expect(await made('50 50, 80 79, 82').find()).toMatchObject({ ply: 5, kind: 'winning' });
    });

    it('is the last own move, if the opponent was to move', async () => {
      expect(await made('50 50, 55 54').place()).toEqual([2, 'open']);
    });

    it('is the mistake that made the visitor give up, if there was one', async () => {
      expect(await made('50 50, 72 45, 45').place()).toEqual([2, 'open']);
      expect(await made('50 50, 90 60, 60').place()).toEqual([2, 'winning']);
      expect(await made('50 50, 62 50, 50').place()).toEqual([3, 'open']);
    });
  });

  describe('of a game that was lost on time', () => {
    it('is the end, if the position was fine', async () => {
      const { find, game } = made('50 50, 72 45, 60');
      const point = (await find({ ending: 'time' }))!;
      expect(point).toMatchObject({ ply: game.moves.length + 1, kind: 'time' });
      expect(point.chanceBefore).toBeCloseTo(60);
      expect(point.facts).toBeUndefined();
    });

    it('is a win that was given away before, unless the visitor was winning at the end as well', async () => {
      const ending = 'time';
      expect(await made('50 50, 90 60, 60').place({ ending })).toEqual([2, 'winning']);
      expect(await made('50 50, 90 60, 80').place({ ending })).toEqual([3, 'time']);
    });

    it('is a mistake like in every other game, if the position was lost', async () => {
      expect(await made('50 50, 60 35, 35').place({ ending: 'time' })).toEqual([2, 'open']);
    });
  });

  describe('of a game that was not lost', () => {
    it('is the last move of a draw, if the visitor was winning until the end', async () => {
      const { place } = made('50 50, 90 60, 85 85, 90 88');
      expect(await place({ result: 'drawn', ending: 'draw' })).toEqual([4, 'winning']);
    });

    it('is a win that was given away for a while', async () => {
      const { place } = made('50 50, 90 40, 40 40, 80 80, 99 99');
      expect(await place({ result: 'won' })).toEqual([2, 'winning']);
    });

    it('does not exist if there was no real mistake', async () => {
      const quiet = made('50 49, 49 48, 48 47');
      expect(await quiet.find({ result: 'won' })).toBeUndefined();
      expect(await quiet.find({ result: 'drawn', ending: 'draw' })).toBeUndefined();
      expect(await made('99 88, 90 86, 99 99').find({ result: 'won' })).toBeUndefined();
    });
  });

  describe('with the scores of the site', () => {
    const chances = '50 50, 60 58, 85 45, 45 40';
    const scores = read(chances).slice(1).map(scoreFor);

    it('needs only the deep looks', async () => {
      const { place, looks } = made(chances);
      expect(await place({ scores })).toEqual([3, 'winning']);
      expect(looks).toEqual([
        { index: 4, isDeep: true },
        { index: 5, isDeep: true },
      ]);
    });

    it('learns from the answer in the game what its own look has missed', async () => {
      const point = (await made(chances, { 5: 84 }).find({ scores }))!;
      expect(point).toMatchObject({ ply: 5, kind: 'winning' });
      expect(point.chanceAfter).toBeCloseTo(45);
    });
  });

  it('is not searched any more when nobody needs it', async () => {
    const cancel = new AbortController();
    const look: Look = async (_, options) => {
      cancel.abort();
      options.signal!.throwIfAborted();
      throw new Error('It goes on');
    };
    const search = findTurningPoint(made('50 50, 85 45').game, look, cancel);
    await expect(search).rejects.toThrow(/abort/i);
  });

  it('can be a move that is known already', async () => {
    const lost = made('50 50, 85 45, 60 30');
    const at = (ply: number) => lookAtMove(lost.game, ply, lost.look, { signal });
    expect(await at(3)).toMatchObject({ ply: 3, kind: 'winning' });
    expect(await at(5)).toMatchObject({ ply: 5, kind: 'open' });
    expect(await at(1)).toMatchObject({ ply: 1, kind: 'slow', facts: undefined });
    const late = made('50 50, 60');
    const game = { ...late.game, ending: 'time' as const };
    expect(await lookAtMove(game, 3, late.look, { signal })).toMatchObject({ kind: 'time' });
  });

  it('is refused if a stranger has made a link to a game that nobody can save', async () => {
    const { game, look } = made('50 50, 20 5, 19 5');
    expect(await lookAtMove(game, 3, look, { signal })).toMatchObject({ kind: 'slow' });
    await expect(lookAtMove(game, 5, look, { signal })).rejects.toThrow(
      'Nobody can save this king',
    );
  });
});

describe('the turning point of a real game', () => {
  const { pgn, evaluations, side } = getExample('knight-forks')!;
  const { moves } = readGame(pgn);
  const positions = [moves[0].before, ...moves.map(({ after }) => after)];

  it('is the fork that would have won the queen, and not the last small slip', async () => {
    const game = { ...LOST, side, moves: moves.map(({ uci }) => uci) };
    const look: Look = async (fen) => evaluations[positions.indexOf(fen)];
    const point = (await findTurningPoint(game, look, { signal }))!;
    expect(point).toMatchObject({ kind: 'winning', facts: { move: { san: 'Nxb6' } } });
    expect(point.chanceBefore).toBe(chanceToWin(evaluations[22].score, side));
    expect(point.words).toMatchObject({ title: 'A chance to win a queen' });
  });
});
