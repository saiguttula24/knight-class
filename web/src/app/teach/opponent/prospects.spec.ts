import { Chess } from 'chess.js';
import { boardOf, nameOf, play } from '../../../../../api/src/chess/board';
import type { Pattern } from '../contract';
import { PATTERNS } from '../reader/habits';
import { looseOf } from './options';
import { findProspects, tensionOf } from './prospects';

/** The position after these moves. Black is to move. */
function after(moves: string): string {
  const chess = new Chess();
  for (const move of moves.split(' ')) chess.move(move);
  return chess.fen();
}
const NIMZOWITSCH = after('e4 Nc6 d4 d6 Nf3 Nf6 Nc3 g6 Be3 Bg7 Be2');
const FRENCH = after('e4 e6 d4 d5 Nc3 Bb4 e5 Ne7 a3 Bxc3+ bxc3 b6 Qg4 O-O Nf3');
const PIRC = after('e4 d6 d4 Nf6 Nc3 g6 g3 Bg7 Bg2 O-O Nge2 Nc6 O-O');

/** 'c8e6 d4d5': the move of the opponent, and what it gives the pupil */
const ideasIn = (fen: string, pattern: Pattern): string[] =>
  findProspects(boardOf(fen), pattern).map(
    ({ offer, use }) =>
      `${nameOf(offer.from)}${nameOf(offer.to)} ${nameOf(use.from)}${nameOf(use.to)}`,
  );

describe('the quick look for ideas', () => {
  it('finds the moves after which one pawn attacks two pieces', () => {
    expect(ideasIn(NIMZOWITSCH, 'fork')).toContain('c8e6 d4d5');
  });

  it('finds the moves after which a pinned pawn cannot take back', () => {
    expect(ideasIn(FRENCH, 'pin')).toContain('h7h6 c1h6');
  });

  it('finds the moves after which a pawn opens the line of a bishop', () => {
    expect(ideasIn(PIRC, 'discovered-attack')).toContain('b7b5 e4e5');
  });

  it('never proposes to leave a piece hanging', () => {
    for (const board of [NIMZOWITSCH, FRENCH, PIRC].map(boardOf)) {
      for (const { offer } of PATTERNS.flatMap((pattern) => findProspects(board, pattern))) {
        expect(looseOf(play(board, offer.from, offer.to))).toBeLessThan(2);
      }
    }
  });

  it('feels how much of the pattern is on the board already', () => {
    const start = after('e4');
    expect(tensionOf(boardOf(FRENCH), 'pin')).toBeGreaterThan(tensionOf(boardOf(start), 'pin'));
    const loose = after('e4 d6 d4 Nf6 Nc3 g6 g3 Bg7 Bg2 O-O Nge2 Nc6 O-O b5');
    expect(tensionOf(boardOf(PIRC), 'discovered-attack')).toBe(0);
    expect(tensionOf(boardOf(loose), 'discovered-attack')).toBeGreaterThan(0);
  });
});
