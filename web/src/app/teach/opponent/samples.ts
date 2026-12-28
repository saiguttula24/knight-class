// Three positions with a chance for the pupil, for the tests. White is to move.
import type { Evaluation } from '../../../../../api/src/contract';

const line = (cp: number, ...moves: string[]): Evaluation => ({
  score: { cp },
  line: moves,
  depth: 12,
});

/** After 1. e4 Nc6 2. d4 d6 3. Nf3 Nf6 4. Nc3 g6 5. Be3 Bg7 6. Be2 Be6: the pawn goes to d5. */
export const FORK = {
  fen: 'r2qk2r/ppp1ppbp/2npbnp1/8/3PP3/2N1BN2/PPP1BPPP/R2QK2R w KQkq - 4 7',
  best: line(450, 'd4d5', 'e6g4', 'd5c6', 'b7c6'),
};
/** A normal move in the same position */
export const OTHER = line(60, 'e1g1', 'e8g8', 'h2h3', 'a7a6');

/** The French Defense with a queen on g4: the bishop takes on h6, because the pawn on g7 is pinned to the king. */
export const PIN = {
  fen: 'rnbq1rk1/p1p1npp1/1p2p2p/3pP3/3P2Q1/P1P2N2/2P2PPP/R1B1KB1R w KQ - 0 9',
  best: line(330, 'c1h6', 'e7g6', 'h6g5', 'd8d7'),
};

/** The Pirc Defense with a bishop on g2: the pawn goes to e5 and attacks a knight, and the bishop attacks the other one. */
export const DISCOVERED = {
  fen: 'r1bq1rk1/p1p1ppbp/2np1np1/1p6/3PP3/2N3P1/PPP1NPBP/R1BQ1RK1 w - b6 0 8',
  best: line(380, 'e4e5', 'f6d7', 'g2c6', 'a8b8'),
};
