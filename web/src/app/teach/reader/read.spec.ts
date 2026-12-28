import { readGame } from '../../../../../api/src/chess';
import type { Color, Evaluation, Score } from '../../../../../api/src/contract';
import { getExample } from '../../../../../api/src/recorded';
import type { PlayedGame } from '../../games/game';
import type { Compare } from '../contract';
import { readGames } from './read';

const { pgn, evaluations } = getExample('knight-forks')!;
const { moves } = readGame(pgn);
const saved = new Map(
  [moves[0].before, ...moves.map(({ after }) => after)].map((fen, index) => [
    fen,
    evaluations[index],
  ]),
);
const FORK = 'r1b2rk1/ppp2pp1/1b1p2qp/n2Np3/P1B1P3/2PP1N2/1P3PPP/R2Q1RK1 w - - 1 12';

const played = (side: Color, changes: Partial<PlayedGame> = {}): PlayedGame => ({
  id: 'ours:knight-forks',
  from: 'ours',
  side,
  opponent: '',
  moves: moves.map(({ uci }) => uci),
  result: side === 'white' ? 'lost' : 'won',
  ending: 'resigned',
  ...changes,
});

/** Answers from the saved evaluations. The second line is worse by so many hundredths of a pawn, its moves do not matter. */
const engine = (gap = 300) =>
  vi.fn<Compare>(async (fen, { lines }) => {
    const best = saved.get(fen)!;
    return lines === 1 ? [best] : [best, { ...best, score: worse(best.score, fen, gap) }];
  });

function worse(score: Score, fen: string, gap: number): Score {
  const sign = fen.includes(' w ') ? 1 : -1;
  return { cp: ('cp' in score ? score.cp : 1000 * sign) - sign * gap };
}

describe('the reader', () => {
  it('finds the fork that White has overlooked, and the one that White has seen', async () => {
    const [read] = await readGames([played('white')], engine());
    expect(read.chances).toEqual([
      { pattern: 'fork', ply: 23, fen: FORK, best: 'd5e7', played: 'd5b6', wasSeen: false },
      expect.objectContaining({ pattern: 'fork', ply: 37, best: 'h4g6', wasSeen: true }),
    ]);
  });

  it('finds the pin and the fork of Black', async () => {
    const [read] = await readGames([played('black')], engine());
    expect(read.chances).toEqual([
      expect.objectContaining({ pattern: 'pin', ply: 28, best: 'g4h3', wasSeen: true }),
      expect.objectContaining({ pattern: 'fork', ply: 52, best: 'f4e2', wasSeen: true }),
    ]);
  });

  it('does not call it a chance if another move is nearly as good', async () => {
    const [read] = await readGames([played('white')], engine(100));
    expect(read.chances).toEqual([]);
  });

  it('counts another move that is about as strong as seen', async () => {
    const compare = engine();
    const { after } = moves[22];
    const strong: Evaluation = { ...saved.get(after)!, score: { cp: 600 } };
    const [read] = await readGames([played('white')], async (fen, options) =>
      fen === after ? [strong] : compare(fen, options),
    );
    expect(read.chances[0]).toMatchObject({ ply: 23, best: 'd5e7', wasSeen: true });
  });

  it('gives the chance to win of the pupil before the first move and after every half-move', async () => {
    const [white, black] = await readGames([played('white'), played('black')], engine());
    expect(white.line).toHaveLength(moves.length + 1);
    expect(white.line[22]).toBeCloseTo(91, 0);
    expect(white.line.at(-1)).toBeCloseTo(8, 0);
    white.line.forEach((chance, index) => expect(chance + black.line[index]).toBeCloseTo(100));
  });

  it('takes the scores of the site where there are some, and asks the engine less', async () => {
    const scores = evaluations.slice(1).map(({ score }) => score);
    const [without, compare] = [engine(), engine()];
    const [expected] = await readGames([played('white')], without);
    const [read] = await readGames([played('white', { scores })], compare);
    expect({ ...read, game: undefined }).toEqual({ ...expected, game: undefined });
    // Only the position before the first move has no score. The looks at possible chances are the same.
    expect(without.mock.calls.length - compare.mock.calls.length).toBe(scores.length);
  });

  it('hands out every game as soon as it is read', async () => {
    const games = [played('white'), played('black')];
    const onGame = vi.fn();
    const reads = await readGames(games, engine(), { onGame });
    expect(onGame.mock.calls).toEqual(reads.map((read) => [read]));
    expect(reads.map(({ game }) => game)).toEqual(games);
  });

  it('stops when nobody needs it any more', async () => {
    const [stop, compare] = [new AbortController(), engine()];
    let asked = 0;
    const onGame = () => {
      asked = compare.mock.calls.length;
      stop.abort();
    };
    const reading = readGames([played('white'), played('black')], compare, {
      onGame,
      signal: stop.signal,
    });
    await expect(reading).rejects.toMatchObject({ name: 'AbortError' });
    expect(compare.mock.calls).toHaveLength(asked);
  });
});
