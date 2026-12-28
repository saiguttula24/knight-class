import { fromMoves } from '../../../../api/src/chess';
import type { Compare } from './contract';
import { LiveLines } from './live-lines';
import { playedGame } from './samples';

/** White is a little better in every position. */
const compare: Compare = async () => [{ score: { cp: 100 }, line: ['e2e4'], depth: 8 }];

describe('the lines that grow while the games are read', () => {
  const mine = playedGame({ id: 'one' });
  const theirs = playedGame({ id: 'two', side: 'black', moves: ['d2d4', 'd7d5'] });
  const { moves } = fromMoves(mine.moves);

  it('gain a point for every position that the engine has seen', async () => {
    const live = new LiveLines([mine, theirs]);
    const look = live.watch(compare);
    await look(moves[0].before, { lines: 1, depth: 8 });
    await look(moves[1].after, { lines: 1, depth: 8 });
    expect(live.lines()[0].map(([ply]) => ply)).toEqual([0, 2]);
    expect(live.looked()).toBe(2);
  });

  it('show the chance to win of the pupil, whatever side they had', async () => {
    const live = new LiveLines([mine, theirs]);
    const look = live.watch(compare);
    await look(moves[0].after, { lines: 1, depth: 8 });
    await look(fromMoves(theirs.moves).moves[0].after, { lines: 1, depth: 8 });
    expect(live.lines()[0][0][1]).toBeGreaterThan(50);
    expect(live.lines()[1][0][1]).toBeLessThan(50);
  });

  it('replace a point when the engine looks a second time', async () => {
    const live = new LiveLines([mine]);
    const answers = [0, 300];
    const look = live.watch(async () => [{ score: { cp: answers.shift()! }, line: [], depth: 8 }]);
    await look(moves[0].before, { lines: 1, depth: 8 });
    await look(moves[0].before, { lines: 2, depth: 12 });
    expect(live.lines()[0]).toHaveLength(1);
    expect(live.lines()[0][0][1]).toBeGreaterThan(70);
  });

  it('begin with the first move, also if another game has begun in the same way', async () => {
    const same = playedGame({ id: 'three', moves: ['e2e4', 'c7c5'] });
    const live = new LiveLines([mine, same]);
    const look = live.watch(compare);
    for (const { before } of moves) await look(before, { lines: 1, depth: 8 });
    await look(fromMoves(same.moves).moves[1].after, { lines: 1, depth: 8 });
    expect(live.lines()[1].map(([ply]) => ply)).toEqual([0, 1, 2]);
  });

  it('do not mind positions that belong to no game', async () => {
    const live = new LiveLines([mine]);
    await live.watch(compare)('8/8/8/8/8/8/8/K6k w - - 0 1', { lines: 1, depth: 8 });
    expect(live.lines()).toEqual([[]]);
  });
});
