import { Chess } from 'chess.js';
import type { Pattern, Start } from '../contract';

/**
 * Openings after which the opponent reaches the pattern most often, and usually after two or three moves in which its plan
 * can be seen. `api/scripts/teach/measure.ts` tells how often. After most other openings it finds a chance in only one or
 * two games out of three.
 */
const OPENINGS: Record<Pattern, [opening: string, moves: string][]> = {
  fork: [
    [
      'Sicilian Defense, Four Knights Variation',
      'e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6 Ndb5 d6 Bf4 e5 Bg5 Be6',
    ],
    ['Modern Defense', 'e4 g6 d4 Bg7 Nc3 d6 Be3 Nc6 Nf3 Bg4 Qd3 Bxf3'],
    ['Pirc Defense', 'e4 d6 d4 Nf6 Nc3 g6 Be3 Nc6 Nf3 Bg4 Qd3 Bxf3'],
    ['Nimzowitsch Defense', 'e4 Nc6 d4 d5 exd5 Qxd5 Nf3 Bg4 Be2 Bxf3'],
    ['Scandinavian Defense', 'e4 d5 exd5 Nf6 Nf3 Nxd5 d4 g6 Be2 Bg7 c4 Nb6'],
    ['Scandinavian Defense', 'e4 d5 exd5 Nf6 d4 Nxd5 c4 Nb6 Nf3 g6 Nc3 Bg7'],
    ['Evans Gambit', 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 O-O d6'],
  ],
  pin: [
    ['French Defense, Winawer Variation', 'e4 e6 d4 d5 Nc3 Bb4 e5 Ne7 Qg4 O-O'],
    ['French Defense, Winawer Variation', 'e4 e6 d4 d5 Nc3 Bb4 e5 c5 Qg4 Ne7 Nf3 O-O'],
  ],
  'discovered-attack': [
    ['Center Game', 'e4 e5 d4 exd4 Qxd4 Nc6 Qe3 d6'],
    ['Center Game', 'e4 e5 d4 exd4 Qxd4 Nc6 Qe3 d6 Bd2 Nf6'],
    ['Center Game', 'e4 e5 d4 exd4 Qxd4 Nc6 Qe3 Nf6 Nc3 Bb4 Bd2 h6 a3 Bxc3'],
  ],
};

export const startsOf = (pattern: Pattern): Start[] =>
  OPENINGS[pattern].map(([opening, line]) => replay(opening, line));

function replay(opening: string, line: string): Start {
  const chess = new Chess();
  const moves = line.split(' ');
  for (const move of moves) chess.move(move);
  return { opening, moves, fen: chess.fen() };
}
