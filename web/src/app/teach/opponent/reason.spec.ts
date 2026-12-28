import { stepOf } from './options';
import { reasonOf } from './reason';

/** Black to move in the Italian Game after 5. d3 */
const ITALIAN = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2PP1N2/PP3PPP/RNBQK2R b KQkq - 0 5';
const say = (fen: string, uci: string) => reasonOf(stepOf(fen, uci))?.text;

describe('what a move is good for at first sight', () => {
  it.each([
    [ITALIAN, 'c5f2', 'My bishop takes your pawn on f2.'],
    [ITALIAN, 'e8g8', 'I castle, and my king leaves the middle.'],
    [ITALIAN, 'c6a5', 'My knight attacks your bishop on c4.'],
    [ITALIAN, 'h7h6', 'My pawn keeps your bishop away from g5.'],
    [
      'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2',
      'b8c6',
      'My knight protects my pawn on e5.',
    ],
    [
      'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
      'g8f6',
      'My knight attacks your pawn on e4.',
    ],
    [
      'rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq - 0 1',
      'g8f6',
      'My knight comes into the game.',
    ],
    [
      'rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq - 0 1',
      'd7d5',
      'My pawn goes to the center.',
    ],
    [
      'rnbqkb1r/pppppppp/5n2/4P3/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2',
      'f6d5',
      'Your pawn attacked my knight, so it moves away.',
    ],
    [
      'rnbqkbnr/pppp1ppp/8/4p3/3PP3/8/PPP2PPP/RNBQKBNR b KQkq - 0 2',
      'f8b4',
      'My bishop gives check.',
    ],
    [
      'r3kbnr/ppNqpppp/2n5/8/8/8/PPPPPPPP/R1BQKBNR b KQkq - 0 1',
      'e8d8',
      'Your knight gave check, so my king moves away.',
    ],
  ])('says what the board proves (%#)', (fen, uci, text) => {
    expect(say(fen, uci)).toBe(text);
  });

  it('says nothing if there is nothing to say', () => {
    expect(say(ITALIAN, 'h8g8')).toBeUndefined();
    expect(say(ITALIAN, 'a7a5')).toBeUndefined();
  });
});
