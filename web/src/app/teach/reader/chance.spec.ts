import type { Evaluation, Score } from '../../../../../api/src/contract';
import { chanceIn, isCandidate, mightHoldAChance } from './chance';

const move = (score: Score | number, ...line: string[]): Evaluation => ({
  score: typeof score === 'number' ? { cp: score } : score,
  line,
  depth: 12,
});
/** 12. Ne7+ attacks the king on g8 and the queen on g6. */
const FORK = 'r1b2rk1/ppp2pp1/1b1p2qp/n2Np3/P1B1P3/2PP1N2/1P3PPP/R2Q1RK1 w - - 1 12';
const FORKING = ['d5e7', 'g8h8', 'e7g6', 'f7g6', 'f3d2'];
/** 14… Bxh3, because the pawn on g2 is pinned to the king by the queen on g6 */
const PIN = 'r4rk1/1pp2pp1/1p1p2qp/n3p3/P3P1b1/2PP1N1P/BP3PP1/R2Q1RK1 b - - 0 14';
/** The knight on d3 can take a queen that nobody protects, and attacks both rooks from there. */
const FREE_QUEEN = '6k1/8/2r3r1/4q3/8/3N4/8/7K w - - 0 1';
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('a chance', () => {
  it('is there if one move is clearly the best and uses a pattern', () => {
    expect(chanceIn(FORK, [move(635, ...FORKING), move(60, 'd5b6')])).toBe('fork');
    const pin = move(-166, 'g4h3', 'f3h4', 'g6f6', 'g2h3', 'f6h4');
    expect(chanceIn(PIN, [pin, move(120, 'g4f3')])).toBe('pin');
  });

  it('needs a best move that is at least 1.2 pawns better than the second one', () => {
    expect(chanceIn(FORK, [move(635, ...FORKING), move(515, 'd5b6')])).toBe('fork');
    expect(chanceIn(FORK, [move(635, ...FORKING), move(516, 'd5b6')])).toBeUndefined();
  });

  it('is no chance if the only possible move was played, or if the pupil is lost or winning anyway', () => {
    expect(chanceIn(FORK, [move(635, ...FORKING)])).toBeUndefined();
    expect(chanceIn(FORK, [move(-500, ...FORKING), move(-1200, 'd5b6')])).toBeUndefined();
    expect(chanceIn(FORK, [move(1500, ...FORKING), move(700, 'd5b6')])).toBeUndefined();
  });

  it('is no fork if the move just takes a free piece', () => {
    const taking = move(300, 'd3e5', 'g8f8', 'e5g6', 'c6g6');
    expect(chanceIn(FREE_QUEEN, [taking, move(-900, 'd3e1')])).toBeUndefined();
  });

  it('is only looked for where the board allows one', () => {
    expect(mightHoldAChance(FORK)).toBe(true);
    expect(mightHoldAChance(PIN)).toBe(true);
    expect(mightHoldAChance(START)).toBe(false);
  });

  it('can only be a move that forks two pieces, opens a line or uses a pin', () => {
    expect(isCandidate(FORK, 'd5e7')).toBe(true);
    expect(isCandidate(PIN, 'g4h3')).toBe(true);
    expect(isCandidate(FREE_QUEEN, 'd3e5')).toBe(false);
    expect(isCandidate(FORK, 'd5b6')).toBe(false);
  });
});
