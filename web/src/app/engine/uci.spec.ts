import { readInfo, readRank } from './uci';

const WHITE_TO_MOVE = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';
const BLACK_TO_MOVE = 'r1bq1rk1/pp2bppp/2n1pn2/2pp4/3P1B2/2PBPN2/PP1N1PPP/R2QK2R b KQ - 0 8';

// All lines are recorded output of Stockfish 19 Lite.
describe('readInfo', () => {
  it('reads depth, score and line', () => {
    const line =
      'info depth 13 seldepth 16 multipv 1 score cp 29 nodes 12861 nps 494653 hashfull 4 time 26 pv e2e4 c7c5 g1f3 e7e6';
    expect(readInfo(line, WHITE_TO_MOVE)).toEqual({
      score: { cp: 29 },
      line: ['e2e4', 'c7c5', 'g1f3', 'e7e6'],
      depth: 13,
    });
  });

  it('turns the score of Black around, so it is from White’s side', () => {
    const line =
      'info depth 13 seldepth 19 multipv 1 score cp 20 nodes 48020 nps 363787 hashfull 13 time 132 pv f6h5 f4g3 g7g6 d1e2';
    expect(readInfo(line, BLACK_TO_MOVE)?.score).toEqual({ cp: -20 });
  });

  it('reads a forced mate for both sides', () => {
    const white =
      'info depth 6 seldepth 2 multipv 1 score mate 1 nodes 262 nps 32750 hashfull 0 time 8 pv h5f7';
    const black =
      'info depth 8 seldepth 2 multipv 1 score mate 1 nodes 267 nps 133500 hashfull 0 time 2 pv h3h1';
    expect(readInfo(white, WHITE_TO_MOVE)?.score).toEqual({ mate: 1 });
    expect(readInfo(black, '4k3/8/8/8/8/7r/6r1/4K3 b - - 0 1')?.score).toEqual({ mate: -1 });
  });

  it('writes an even score as 0 for both sides', () => {
    const line =
      'info depth 2 seldepth 3 multipv 1 score cp 0 nodes 143 nps 71500 hashfull 0 time 2 pv f6h5';
    expect(readInfo(line, BLACK_TO_MOVE)?.score).toStrictEqual({ cp: 0 });
  });

  it('ignores scores that are only a bound', () => {
    const upper =
      'info depth 16 seldepth 17 multipv 1 score cp 36 upperbound nodes 84763 nps 465730 hashfull 28 time 182 pv e2e4 e7e5';
    const lower =
      'info depth 15 seldepth 21 multipv 1 score cp 29 lowerbound nodes 93700 nps 512021 hashfull 35 time 183 pv e2e4 e7e6';
    expect(readInfo(upper, WHITE_TO_MOVE)).toBeUndefined();
    expect(readInfo(lower, WHITE_TO_MOVE)).toBeUndefined();
  });

  it('ignores a finished game and everything that is not a result', () => {
    for (const line of [
      'info depth 0 score mate 0',
      'info depth 0 score cp 0',
      'bestmove (none)',
      'info string Network replica 1: Local memory.',
      'readyok',
    ]) {
      expect(readInfo(line, WHITE_TO_MOVE)).toBeUndefined();
    }
  });
});

describe('readRank', () => {
  it('reads the place of a move when the engine compares several', () => {
    const second =
      'info depth 6 seldepth 8 multipv 2 score cp 0 nodes 4012 nps 401200 hashfull 1 time 10 pv c8e6 a2e6 f7e6';
    expect(readRank(second)).toBe(2);
    expect(readInfo(second, WHITE_TO_MOVE)?.line[0]).toBe('c8e6');
  });
});
