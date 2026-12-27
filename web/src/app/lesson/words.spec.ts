import type { Game } from '../../../../api/src/contract';
import { facts, line } from './samples';
import type { Try } from './steps';
import { sayLoss, sayNotAMove, sayPosition, sayProgress, sayShown, sayStanding, sayTitle, sayTriedByCoach, sayTry, sayWhoIsAhead, sayWhoWrote, sayWhyNoCoach, sayWhyNoQuestions } from './words';

const tried = (verdict: Try['verdict'], more = {}): Try => ({
  uci: 'd7d5',
  verdict,
  line: line('tried', 'black', [['d5', 'd7d5'], ['Bxd5', 'c4d5']], { chance: 30, ...more }),
});

describe('what the pupil hears after a try', () => {
  it('says a clear yes to the best move', () => {
    const best: Try = { uci: 'g8f6', verdict: 'best', line: facts().better };

    expect(sayTry(best, facts(), 0)).toBe('Yes. Nf6 is the best move.');
  });

  it('counts another good move and names the first choice of the engine', () => {
    expect(sayTry(tried('good'), facts(), 0)).toBe('Yes, d5 is a good move. The engine likes Nf6 a little more.');
  });

  it('says in one sentence what the opponent answers and wins', () => {
    const lost = tried('wrong', { material: 'White wins a pawn.' });

    expect(sayTry(lost, facts(), 0)).toBe('Not this one. White answers Bxd5 and wins a pawn.');
  });

  it('compares the chances if the opponent wins nothing that can be counted', () => {
    expect(sayTry(tried('wrong'), facts(), 0)).toBe(
      "Not this one. White answers Bxd5. Black's chance to win falls from 62 to 30 in 100.",
    );
  });

  it('does not call material that the pupil wins a loss', () => {
    const greedy = tried('wrong', { material: 'Black wins a pawn.' });

    expect(sayTry(greedy, facts(), 0)).toContain("White answers Bxd5. Black's chance to win falls from 62 to 30");
  });

  it('calls a checkmate a checkmate', () => {
    const mated: Try = { uci: 'h7h6', verdict: 'wrong', line: line('tried', 'black', [['h6', 'h7h6'], ['Qxf7#', 'h5f7']], { chance: 0, score: { mate: 1 } }) };

    expect(sayTry(mated, facts(), 0)).toBe('Not this one. White answers Qxf7#, and that is checkmate.');
  });

  it('says so when the opponent can force a mate', () => {
    const lost = tried('wrong', { chance: 0, score: { mate: 3 } });

    expect(sayTry(lost, facts(), 0)).toBe('Not this one. White answers Bxd5 and can force checkmate.');
  });

  it('recognises the move of the game', () => {
    const again: Try = { uci: 'b6b2', verdict: 'game', line: facts().played };

    expect(sayTry(again, facts(), 0)).toBe('Qxb2 is the move from the game. White answers Rb1 and wins a queen for a rook.');
  });

  it('stays friendly after several tries', () => {
    expect(sayTry(tried('wrong'), facts(), 1)).toMatch(/^Not that one either\./);
    expect(sayTry(tried('wrong'), facts(), 2)).toMatch(/^Not yet\. This is a hard one\./);
    expect(sayTry(tried('wrong'), facts(), 7)).toMatch(/^Not yet\. This is a hard one\./);
  });

  it('still says something if the try ends the game', () => {
    const last: Try = { uci: 'd7d5', verdict: 'wrong', line: line('tried', 'black', [['d5', 'd7d5']], { chance: 50 }) };

    expect(sayTry(last, facts(), 0)).toBe("Not this one. Black's chance to win falls from 62 to 50 in 100.");
  });

  it('explains a move that the coach tried', () => {
    const { line: greedy } = tried('wrong', { material: 'White wins a pawn.' });

    expect(sayTriedByCoach(greedy, facts())).toBe('What about d5? White answers Bxd5 and wins a pawn.');
  });

  it('names the move of the engine when the pupil asks for it', () => {
    expect(sayShown(facts())).toBe('The engine plays Nf6 here.');
  });
});

describe('words about the game', () => {
  it('says what a move cost in whole numbers', () => {
    expect(sayLoss(facts())).toBe("Black's chance to win fell from 62 to 18 in 100.");
  });

  it('says who is ahead in plain words', () => {
    expect(sayWhoIsAhead(50)).toBe('The game is level');
    expect(sayWhoIsAhead(44)).toBe('The game is level');
    expect(sayWhoIsAhead(60)).toBe('White is a little better');
    expect(sayWhoIsAhead(25)).toBe('Black is clearly better');
    expect(sayWhoIsAhead(97)).toBe('White is winning');
    expect(sayWhoIsAhead(0)).toBe('Black is winning');
  });

  it('counts moves, not half-moves, while the engine works', () => {
    expect(sayProgress(0, 81, false)).toBe('Looking at move 1 of 40');
    expect(sayProgress(45, 81, false)).toBe('Looking at move 23 of 40');
    expect(sayProgress(80, 81, false)).toBe('Looking at move 40 of 40');
  });

  it('says so when the engine comes back to a move', () => {
    expect(sayProgress(27, 81, true)).toBe('Looking again at move 14');
  });

  const game: Game = { moves: [{ ply: 1, color: 'white', san: 'e4', uci: 'e2e4', before: 'x w - - 0 1', after: 'y' }] };

  it('names a position by the move before it', () => {
    expect(sayPosition(game, 0)).toBe('The starting position');
    expect(sayPosition(game, 1)).toBe('After 1. e4');
  });

  it('says who is ahead after a move, and that a checkmate is the end', () => {
    const mated: Game = { moves: [{ ...game.moves[0]!, san: 'Qg2#' }] };
    expect(sayStanding(game, 1, 60)).toBe('After 1. e4. White is a little better.');
    expect(sayStanding(game, 1)).toBe('After 1. e4');
    expect(sayStanding(mated, 1, 100)).toBe('After 1. Qg2#. That is checkmate.');
  });

  it('uses the names of a game only if both are there', () => {
    expect(sayTitle(game)).toBe('Your game');
    expect(sayTitle({ ...game, white: 'Anna', black: 'Ben', event: 'Club night', year: '2024' })).toBe('Anna against Ben, Club night 2024');
    expect(sayTitle({ ...game, white: 'Anna', black: 'Ben' })).toBe('Anna against Ben');
  });
});

describe('why the texts come from the code', () => {
  const open = { available: true, left: { lessons: 2, questions: 5 } };

  it('says nothing if the coach can write', () => {
    expect(sayWhyNoCoach(open, 80)).toBeUndefined();
    expect(sayWhyNoQuestions(open)).toBeUndefined();
  });

  it('says that the free amount of the day is used up', () => {
    expect(sayWhyNoCoach({ ...open, available: false }, 80)).toMatch(/has used up its free amount for today, so the texts of this lesson come from the code\.$/);
  });

  it('says that the visitor has used the lessons of the day', () => {
    expect(sayWhyNoCoach({ ...open, left: { lessons: 0, questions: 5 } }, 80)).toMatch(/^You have used your live lessons for today/);
  });

  it('says that the server cannot be reached', () => {
    expect(sayWhyNoCoach(undefined, 80)).toMatch(/^The coach cannot be reached right now/);
    expect(sayWhyNoQuestions(undefined)).toMatch(/cannot be reached/);
  });

  it('says that a game is too long for the coach', () => {
    expect(sayWhyNoCoach(open, 301)).toMatch(/^This game is too long for the coach/);
  });

  it('says that the questions of the day are used up', () => {
    expect(sayWhyNoQuestions({ ...open, left: { lessons: 2, questions: 0 } })).toMatch(/^You have asked all your questions for today/);
  });
});

describe('who wrote the words', () => {
  it('says that the coach is still writing', () => {
    expect(sayWhoWrote('engine', { state: 'writing', note: '' })).toMatch(/The coach is still writing/);
  });

  it('gives the reason if the coach is off', () => {
    expect(sayWhoWrote('engine', { state: 'off', note: 'A reason.' })).toBe('A reason.');
  });

  it('names the coach and the check for a live lesson', () => {
    expect(sayWhoWrote('coach', { state: 'ready', note: '' })).toBe('The AI coach wrote these words, and the code checked every sentence.');
  });

  it('says that no AI runs for a saved example', () => {
    expect(sayWhoWrote('coach', { state: 'saved', note: '' })).toMatch(/No AI runs now\.$/);
  });

  it('names the code for a text that did not pass the check', () => {
    expect(sayWhoWrote('engine', { state: 'ready', note: '' })).toBe('The code wrote these words from the lines of the engine.');
  });
});

describe('a typed move that cannot be read', () => {
  it('repeats what was typed and says how to write a move', () => {
    expect(sayNotAMove('Kf9')).toBe('“Kf9” is not a move in this position. Write it like Nf3 or e2e4, or make the move on the board.');
  });
});
