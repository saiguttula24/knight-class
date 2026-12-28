import { Chess } from 'chess.js';
import { PATTERNS } from '../reader/habits';
import { startsOf } from './starts';

describe('the openings', () => {
  it.each(PATTERNS)('are more than one, and all different (%s)', (pattern) => {
    const starts = startsOf(pattern);
    expect(starts.length).toBeGreaterThanOrEqual(2);
    expect(new Set(starts.map(({ fen }) => fen)).size).toBe(starts.length);
  });

  it.each(PATTERNS)('end with the pupil to move, right after the first moves (%s)', (pattern) => {
    for (const { opening, moves, fen } of startsOf(pattern)) {
      const chess = new Chess();
      for (const move of moves) chess.move(move);
      expect(chess.fen(), opening).toBe(fen);
      expect(chess.turn(), opening).toBe('w');
      expect(chess.moveNumber(), opening).toBeGreaterThanOrEqual(4);
      expect(chess.moveNumber(), opening).toBeLessThanOrEqual(9);
    }
  });
});
