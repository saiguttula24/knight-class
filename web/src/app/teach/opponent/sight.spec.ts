import type { Evaluation } from '../../../../../api/src/contract';
import type { Pattern } from '../contract';
import { DISCOVERED, FORK, OTHER, PIN } from './samples';
import { findChance, seePattern } from './sight';

describe('what the pupil could see', () => {
  it('is drawn with a line from the attacker to each of its targets', () => {
    const fork = seePattern(FORK.fen, FORK.best, 'fork');
    expect(fork?.links).toEqual([
      ['d5', 'e6'],
      ['d5', 'c6'],
    ]);
    expect(fork?.text).toContain('Your pawn on d5 attacks');
  });

  it('is drawn through the pinned piece to the king', () => {
    const pin = seePattern(PIN.fen, PIN.best, 'pin');
    expect(pin?.links).toEqual([
      ['g4', 'g7'],
      ['g7', 'g8'],
    ]);
    expect(pin?.text).toContain('cannot take back on h6');
  });

  it('is drawn along the line that opens', () => {
    const discovered = seePattern(DISCOVERED.fen, DISCOVERED.best, 'discovered-attack');
    expect(discovered?.links[0]).toEqual(['g2', 'c6']);
    expect(discovered?.links[1]).toEqual(['e5', 'f6']);
  });

  it('is no pin if the finder does not name the king, because only he forbids to take back', () => {
    const fen = 'r5k1/pppbq1pp/2n1p3/5r2/2Bp1NQ1/7P/PPP2PP1/R4RK1 w - - 2 16';
    const line = ['g4f5', 'g8h8', 'f5e4', 'e6e5', 'f4d5', 'e7e6', 'd5c7'];
    expect(seePattern(fen, { line, score: { cp: 554 }, depth: 7 }, 'pin')).toBeUndefined();
  });

  it('is nothing if the move does not use the pattern', () => {
    expect(seePattern(FORK.fen, FORK.best, 'pin')).toBeUndefined();
    expect(seePattern(FORK.fen, OTHER, 'fork')).toBeUndefined();
  });
});

describe('a chance', () => {
  const ask = (answers: Evaluation[][]) => {
    const depths: number[] = [];
    const compare = (_: string, { depth }: { depth: number }) => {
      depths.push(depth);
      return Promise.resolve(answers[depths.length - 1]);
    };
    const find = (pattern: Pattern) => findChance(compare, FORK.fen, pattern);
    return { find, depths };
  };

  it('counts only if a careful look confirms the short one', async () => {
    const clear = [FORK.best, OTHER];
    const vague = [FORK.best, { ...OTHER, score: { cp: 400 } }];
    expect(await ask([clear, clear, clear]).find('fork')).toMatchObject({
      uci: 'd4d5',
      score: 450,
    });
    expect(await ask([clear, vague]).find('fork')).toBeUndefined();
    expect(await ask([clear, clear, vague]).find('fork')).toBeUndefined();
  });

  it('gets no careful look if the short one finds nothing', async () => {
    const { find, depths } = ask([[OTHER, FORK.best]]);
    expect(await find('fork')).toBeUndefined();
    expect(depths).toHaveLength(1);
  });

  it('has to be one for the pattern that the pupil needs', async () => {
    const clear = [FORK.best, OTHER];
    expect(await ask([clear, clear]).find('pin')).toBeUndefined();
  });
});
