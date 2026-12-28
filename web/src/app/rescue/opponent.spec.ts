import type { Evaluation, Score } from '../../../../api/src/contract';
import { chooseMove, isFarAhead, strengthOf, type Strength } from './opponent';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
/** Black to move. The pawn on e6 can take a queen, and the queen on h4 can take a pawn that is protected. */
const FREE_QUEEN = 'rnb1kbnr/pppp1ppp/4p3/3Q4/4P2q/3P4/PPP2PPP/RNB1KBNR b KQkq - 0 14';

const move = (uci: string, score: Score | number): Evaluation => ({
  score: typeof score === 'number' ? { cp: score } : score,
  line: [uci],
  depth: 1,
});
const careful: Strength = { depth: 1, doubt: 50, carelessness: 0 };
const careless: Strength = { ...careful, carelessness: 1 };

/** The same numbers in every run, so that no test fails by chance */
function dice(): () => number {
  let seed = 42;
  return () => (seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647;
}

/** How often each move comes in 400 choices, in percent */
function shares(fen: string, seen: Evaluation[], strength: Strength): (uci: string) => number {
  const random = dice();
  const chosen = Array.from({ length: 400 }, () => chooseMove(fen, seen, strength, random));
  return (uci) => chosen.filter(({ line }) => line[0] === uci).length / 4;
}

describe('the opponent', () => {
  it('sees more, doubts less and looks more often at the answer, the higher the rating is', () => {
    const ratings = [100, 200, 400, 550, 700, 1000, 1300, 1600, 2000, 2800];
    const strengths = ratings.map(strengthOf);
    for (const [index, { depth, doubt, carelessness }] of strengths.entries()) {
      const weaker = strengths[index - 1] ?? { depth: 1, doubt: Infinity, carelessness: 1 };
      expect(depth).toBeGreaterThanOrEqual(weaker.depth);
      expect(doubt).toBeLessThanOrEqual(weaker.doubt);
      expect(carelessness).toBeLessThanOrEqual(weaker.carelessness);
    }
    expect(strengthOf(550).doubt).toBeLessThan(strengthOf(400).doubt);
    expect([strengthOf(100), strengthOf(2800)]).toEqual([strengthOf(200), strengthOf(2000)]);
  });

  it('takes a free queen, also as a beginner', () => {
    const quiet = ['a7a6', 'b7b6', 'c7c6', 'd7d6', 'g7g6'].map((uci) => move(uci, 30));
    const share = shares(FREE_QUEEN, [move('e6d5', -870), ...quiet], strengthOf(400));
    expect(share('e6d5')).toBeGreaterThan(95);
  });

  it('gives a queen for a pawn only when it does not look at the answer', () => {
    const seen = [move('d7d6', 0), move('g8f6', 10), move('h4e4', 800)];
    expect(shares(FREE_QUEEN, seen, careful)('h4e4')).toBe(0);
    expect(shares(FREE_QUEEN, seen, careless)('h4e4')).toBeGreaterThan(30);
  });

  it('sees that a square is protected, also without a look at the answer, if it is no beginner', () => {
    const seen = [move('d7d6', 0), move('h4e4', 800), move('h4g3', 900)];
    const share = shares(FREE_QUEEN, seen, { ...careful, carelessness: 0.3 });
    expect(share('h4e4') + share('h4g3')).toBeLessThan(5);
    const beginner = shares(FREE_QUEEN, seen, strengthOf(400));
    expect(beginner('h4e4')).toBeGreaterThan(30);
  });

  it('leaves a piece in danger only when it does not look at the answer', () => {
    /** The pawn on d4 attacks the knight on c3. */
    const danger = 'rnbqkbnr/ppp2ppp/8/4p3/3pP3/2NP1N2/PPP2PPP/R1BQKB1R w KQkq - 0 15';
    const seen = [move('c3e2', 0), move('f1e2', -300)];
    expect(shares(danger, seen, careful)('f1e2')).toBeLessThan(2);
    expect(shares(danger, seen, careless)('f1e2')).toBeGreaterThan(50);
  });

  it('does not always play the same, and prefers what looks better', () => {
    const share = shares(START, [move('e2e4', 40), move('d2d4', 20), move('b1c3', -10)], careful);
    expect(share('e2e4')).toBeGreaterThan(share('d2d4'));
    expect(share('d2d4')).toBeGreaterThan(share('b1c3'));
    expect(share('b1c3')).toBeGreaterThan(5);
  });

  it('prefers moves that are good for something', () => {
    const share = shares(START, [move('a2a4', 30), move('e2e4', 30)], careful);
    expect(share('e2e4')).toBeGreaterThan(75);
    expect(share('a2a4')).toBeGreaterThan(5);
  });

  it('plays a move without a reason if nothing else is as good', () => {
    const share = shares(START, [move('a2a4', 0), move('e2e4', -400)], careful);
    expect(share('a2a4')).toBeGreaterThan(98);
  });

  it('plays the first moves better, because everybody has seen them before', () => {
    const seen = [move('e2e4', 40), move('g1h3', -40)];
    const later = START.replace('0 1', '0 21');
    expect(shares(START, seen, careful)('g1h3')).toBeLessThan(
      shares(later, seen, careful)('g1h3') / 2,
    );
  });

  it('counts from its own side', () => {
    const seen = [move('d7d6', 500), move('g8f6', -500)];
    expect(shares(FREE_QUEEN, seen, careful)('g8f6')).toBe(100);
  });

  it('has won with a queen and a rook more at the beginning, and with a piece more in a long game', () => {
    const isWon = (move: number, cp: number, side = 'w') =>
      isFarAhead(`8/8/8/8/8/8/8/8 ${side} - - 0 ${move}`, [{ score: { cp }, line: [], depth: 1 }]);
    expect([isWon(5, 900), isWon(5, 1300)]).toEqual([false, true]);
    expect([isWon(50, 200), isWon(50, 350)]).toEqual([false, true]);
    expect([isWon(50, -350), isWon(50, -350, 'b')]).toEqual([false, true]);
  });

  it('would rather give checkmate than win a queen, and be checkmated later than now', () => {
    const backRow = '6k1/5ppp/8/7q/8/8/5PPP/3RK3 w - - 0 1';
    const attack = [move('d1d8', { mate: 1 }), move('d1d7', 900)];
    expect(shares(backRow, attack, careful)('d1d8')).toBe(100);
    const defence = [move('e1f1', { mate: -1 }), move('e1d2', { mate: -9 })];
    expect(shares(backRow, defence, careful)('e1d2')).toBe(100);
  });
});
