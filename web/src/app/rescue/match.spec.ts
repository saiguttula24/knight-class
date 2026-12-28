import type { Score } from '../../../../api/src/contract';
import { EngineError } from '../engine/engine';
import { Match } from './match';
import type { ReplyOptions, RescueEngine } from './rescue-engine';

const FOOLS_MATE = 'f2f3 e7e5 g2g4'.split(' ');

describe('a match', () => {
  let replies: string[];
  let score: Score;
  let failure: Error | undefined;
  let asked: ReplyOptions[];

  beforeEach(() => {
    [replies, score, failure, asked] = [[], { cp: 0 }, undefined, []];
  });

  const engine: RescueEngine = {
    look: async () => ({ score, line: ['a2a3'], depth: 10 }),
    reply: async (_, options) => {
      asked.push(options);
      if (failure) throw failure;
      return replies.shift() ?? new Promise<string>(() => {});
    },
  };
  /** Lets everything run that waits for a promise. */
  const settle = () => new Promise((resolve) => setTimeout(resolve));
  const begin = (side: 'white' | 'black', moves?: string[]) =>
    new Match({ side, rating: 700, moves }, engine);

  it('waits for the visitor, and the opponent answers like a person of his rating', async () => {
    replies = ['e7e5'];
    const match = begin('white');
    expect(match.state()).toMatchObject({ phase: 'your-move', moves: [] });
    await match.play('e2e4');
    expect(match.state()).toMatchObject({
      phase: 'your-move',
      moves: ['e2e4', 'e7e5'],
      lastMove: 'e7e5',
    });
    expect(asked).toMatchObject([{ rating: 700 }]);
    expect(asked[0].rescue).toBeUndefined();
  });

  it('shows the move of the visitor while the opponent thinks', () => {
    const match = begin('white');
    void match.play('e2e4');
    expect(match.state()).toMatchObject({ phase: 'answering', lastMove: 'e2e4', moves: ['e2e4'] });
  });

  it('begins with the opponent if the visitor has Black', async () => {
    replies = ['d2d4'];
    const match = begin('black');
    expect(match.state().phase).toBe('answering');
    await settle();
    expect(match.state()).toMatchObject({ phase: 'your-move', moves: ['d2d4'] });
  });

  it('goes on with a saved game, whoever has to move', async () => {
    replies = ['g8f6'];
    const match = begin('white', ['e2e4', 'e7e5', 'g1f3']);
    await settle();
    expect(match.state().moves).toEqual(['e2e4', 'e7e5', 'g1f3', 'g8f6']);
    expect(begin('white', ['e2e4', 'e7e5']).state().phase).toBe('your-move');
  });

  it('takes no move that is not possible, and none while the opponent thinks', async () => {
    const match = begin('white');
    await match.play('e2e5');
    expect(match.state().moves).toEqual([]);
    void match.play('e2e4');
    await match.play('d2d4');
    expect(match.state().moves).toEqual(['e2e4']);
  });

  it('ends with checkmate, for both sides', async () => {
    replies = ['d8h4'];
    const lost = begin('white', FOOLS_MATE.slice(0, 2));
    await lost.play('g2g4');
    expect(lost.state()).toMatchObject({ phase: 'over', result: 'lost', ending: 'mate' });
    const won = begin('black', FOOLS_MATE);
    await won.play('d8h4');
    expect(won.state()).toMatchObject({ phase: 'over', result: 'won', ending: 'mate' });
  });

  it('ends in a draw when a position comes for the third time', async () => {
    const match = begin('white', 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6'.split(' '));
    replies = ['f6g8'];
    await match.play('f3g1');
    expect(match.state()).toMatchObject({ phase: 'over', result: 'drawn', ending: 'draw' });
  });

  it('can be given up at any time', async () => {
    replies = ['e7e5'];
    const match = begin('white');
    void match.play('e2e4');
    match.resign();
    await settle();
    const over = { phase: 'over', result: 'lost', ending: 'resigned', moves: ['e2e4'] };
    expect(match.state()).toMatchObject(over);
    await match.play('d2d4');
    expect(match.state()).toMatchObject(over);
  });

  it('ends when the opponent has had no hope for two turns', async () => {
    replies = ['a7a6', 'b7b6'];
    score = { cp: 1200 };
    const match = begin('white');
    await match.play('e2e4');
    expect(match.state().phase).toBe('your-move');
    await match.play('d2d4');
    expect(match.state()).toMatchObject({ phase: 'over', result: 'won', ending: 'resigned' });
  });

  it('goes on if there is hope again, or if the checkmate is near', async () => {
    replies = ['a7a6', 'b7b6', 'c7c6', 'd7d6'];
    const match = begin('white');
    const scores: Score[] = [{ cp: 1200 }, { cp: 300 }, { cp: 1200 }, { mate: 1 }];
    for (const [index, move] of ['e2e4', 'd2d4', 'g1f3', 'b1c3'].entries()) {
      score = scores[index];
      await match.play(move);
      expect(match.state().phase).toBe('your-move');
    }
  });

  it('gives the move back if the engine does not work, so that the visitor can try again', async () => {
    failure = new EngineError('The chess engine could not be loaded.');
    const match = begin('white');
    await match.play('e2e4');
    expect(match.state()).toMatchObject({
      phase: 'your-move',
      moves: [],
      problem: 'The chess engine could not be loaded.',
    });
    [failure, replies] = [undefined, ['e7e5']];
    await match.play('e2e4');
    expect(match.state().moves).toEqual(['e2e4', 'e7e5']);
    expect(match.state().problem).toBeUndefined();
  });

  it('stops the opponent when it is closed', async () => {
    const match = begin('white');
    void match.play('e2e4');
    await settle();
    expect(asked[0].signal?.aborted).toBe(false);
    match.close();
    expect(asked[0].signal?.aborted).toBe(true);
  });

  it('becomes a game for the shelf', async () => {
    replies = ['d8h4'];
    const match = begin('white', FOOLS_MATE.slice(0, 2));
    expect(() => match.toGame(1)).toThrow('not over');
    await match.play('g2g4');
    expect(match.toGame(1766880000000)).toEqual({
      id: 'here:1766880000000',
      from: 'here',
      side: 'white',
      opponent: 'Computer',
      opponentRating: 700,
      moves: [...FOOLS_MATE, 'd8h4'],
      result: 'lost',
      ending: 'mate',
      playedAt: 1766880000000,
    });
  });
});
