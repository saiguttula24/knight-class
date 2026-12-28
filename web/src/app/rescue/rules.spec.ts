import type { Evaluation } from '../../../../api/src/contract';
import { endingFor, goalFor, isNearlyMate, judgeMove, type Terms } from './rules';

const score = (cp: number, line = ['e2e4']): Evaluation => ({ score: { cp }, line, depth: 16 });
const mate = (moves: number): Evaluation => ({ score: { mate: moves }, line: ['e2e4'], depth: 16 });
/** 0 is a chance of 50, 100 of 59, 200 of 68, 300 of 75, 400 of 81, 600 of 90, 800 of 95 */
const open: Terms = { side: 'white', start: 50, goal: 6 };
const winning: Terms = { side: 'white', start: 81, goal: 3 };

describe('a move of the visitor', () => {
  const isGood = (best: Evaluation, played: Evaluation, terms = open, isFromGame = false) =>
    judgeMove(best, played, terms, isFromGame).isGood;

  it('is good if it gives away less than 10 points of the chance to win', () => {
    expect(isGood(score(0), score(-105))).toBe(true);
    expect(isGood(score(0), score(-115))).toBe(false);
  });

  it('counts from the side of the visitor', () => {
    const black: Terms = { ...open, side: 'black' };
    expect(isGood(score(0), score(-300), black)).toBe(true);
    expect(isGood(score(0), score(300), black)).toBe(false);
    expect(judgeMove(score(-100), score(0), black)).toMatchObject({ chance: 50 });
  });

  it('stays good as long as the win is clear, even if the best one is faster', () => {
    expect(isGood(mate(3), score(600), winning)).toBe(true);
    expect(isGood(mate(3), score(300), winning)).toBe(false);
  });

  it('has to be nearly the best one if a won game slips away', () => {
    expect(isGood(score(300), score(230), winning)).toBe(false);
    expect(isGood(score(240), score(230), winning)).toBe(true);
    expect(isGood(score(300), score(230), open)).toBe(true);
  });

  it('has to be nearly the best one if the game would be lost after it', () => {
    const hard: Terms = { ...open, start: 27 };
    expect(isGood(score(-270), score(-340), hard)).toBe(true);
    expect(isGood(score(-300), score(-390), hard)).toBe(false);
    expect(isGood(score(-380), score(-390), hard)).toBe(true);
  });

  it('is not good if it is the one that lost the game, although it is only a small mistake', () => {
    expect(isGood(score(0), score(-70))).toBe(true);
    expect(isGood(score(0), score(-70), open, true)).toBe(false);
    expect(isGood(mate(3), score(600), winning, true)).toBe(false);
  });

  it('is one of the best if the engine finds nothing better', () => {
    expect(judgeMove(score(20), score(30), open).isBest).toBe(true);
    expect(judgeMove(score(20), score(10), open).isBest).toBe(false);
    expect(judgeMove(mate(2), mate(7), winning)).toMatchObject({ isBest: false, isGood: true });
  });
});

describe('the end of a rescue', () => {
  it('takes three steps if the visitor was winning, and six from an open position', () => {
    expect([100, 75, 74, 40, 20].map(goalFor)).toEqual([3, 3, 6, 6, 6]);
  });

  it('comes when the opponent has no hope any more, after three good moves at the earliest', () => {
    expect(endingFor(2, 99, winning)).toBeUndefined();
    expect(endingFor(3, 94, winning)).toBeUndefined();
    expect(endingFor(3, 95, winning)).toBe('gave-up');
    expect(endingFor(3, 95, open)).toBe('gave-up');
  });

  it('waits for a checkmate that is only one or two moves away, because that is the best end', () => {
    expect([1, 2, 3].map((moves) => isNearlyMate({ mate: moves }))).toEqual([true, true, false]);
    expect(isNearlyMate({ cp: 900 })).toBe(false);
    expect(endingFor(3, 100, winning, true)).toBeUndefined();
    expect(endingFor(5, 100, open, true)).toBeUndefined();
    expect(endingFor(6, 100, winning, true)).toBe('gave-up');
  });

  it('comes after a single move if the king asks for only one', () => {
    expect(endingFor(1, 97, { ...winning, goal: 1 })).toBe('gave-up');
    expect(endingFor(1, 90, { ...winning, goal: 1 })).toBeUndefined();
    expect(endingFor(1, 50, { ...open, goal: 1 })).toBe('held');
  });

  it('does not ask for a whole endgame', () => {
    expect(endingFor(5, 81, winning)).toBeUndefined();
    expect(endingFor(6, 81, winning)).toBe('gave-up');
    expect(endingFor(6, 79, winning)).toBeUndefined();
    expect(endingFor(11, 77, winning)).toBeUndefined();
    expect(endingFor(12, 77, winning)).toBe('gave-up');
  });

  it('comes from an open position after six good moves, as long as the game is not lost', () => {
    expect(endingFor(5, 60, open)).toBeUndefined();
    expect(endingFor(6, 60, open)).toBe('held');
    expect(endingFor(6, 20, open)).toBe('held');
  });

  it('comes at the latest after twelve good moves, and then the king was saved if the win is gone', () => {
    expect(endingFor(11, 60, winning)).toBeUndefined();
    expect(endingFor(12, 60, winning)).toBe('held');
    for (const terms of [open, winning]) {
      for (let chance = 0; chance <= 100; chance++) {
        expect(endingFor(12, chance, terms), `${chance}`).toBeDefined();
      }
    }
  });

  it('is kind if the game is lost, however many good moves there were', () => {
    for (const terms of [open, winning]) {
      expect([1, 6, 12].map((moves) => endingFor(moves, 19, terms))).toEqual(
        Array(3).fill('too-hard'),
      );
    }
  });
});
