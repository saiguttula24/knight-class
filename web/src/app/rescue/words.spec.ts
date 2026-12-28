import { chanceToWin, describeMove, findFacts } from '../../../../api/src/chess';
import type { Evaluation, GameMove, MomentFacts, Score } from '../../../../api/src/contract';
import { sayDraw, sayHelp, sayLoss } from './words';

/** What the engine says: the score from White's side, a number for hundredths of a pawn, and the line in UCI */
type Said = [score: number | Score, line: string];

const read = ([score, line]: Said): Evaluation => ({
  score: typeof score === 'number' ? { cp: score } : score,
  line: line.split(' '),
  depth: 16,
});

/** The facts about the first move of `played`. `better` begins with the best move. `before` was played right before. */
function factsOf(fen: string, played: Said, better: Said, before = ''): MomentFacts {
  const [seen, best] = [read(played), read(better)];
  const moves: GameMove[] = [];
  for (const uci of [...before.split(' ').filter(Boolean), seen.line[0]]) {
    const { text, ...move } = describeMove(moves.at(-1)?.after ?? fen, uci);
    moves.push({ ply: moves.length + 1, ...move });
  }
  const { ply, color } = moves.at(-1)!;
  const [chanceBefore, chanceAfter] = [best, seen].map(({ score }) => chanceToWin(score, color));
  const moment = { ply, mark: '??' as const, chanceBefore, chanceAfter };
  return findFacts({ moves }, moment, { ...seen, line: seen.line.slice(1) }, best);
}

const RUY = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
/** Anderssen against Dufresne, 1852, before 19… Qxf3 */
const EVERGREEN = '1r2k1r1/pbppnp1p/1bn2P2/7q/Q7/B1PB1N2/P4PPP/3RR1K1 b - - 2 19';

describe('what a stopped move loses', () => {
  const say = (...facts: Parameters<typeof factsOf>) => sayLoss(factsOf(...facts));

  it('is the game, if the answer is checkmate or leads to it', () => {
    const fool = 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2';
    expect(say(fool, [{ mate: -1 }, 'g2g4 d8h4'], [-68, 'e2e4 d7d5'])).toBe(
      'Black gives checkmate with Qh4#.',
    );
    const vienna = 'rnb1kb1r/pp3ppp/2p2n2/4q3/4N3/3Q4/PPPB1PPP/2KR1BNR b kq - 1 8';
    const mate: Said = [{ mate: 3 }, 'f6e4 d3d8 e8d8 d2g5 d8c7 g5d8'];
    expect(say(vienna, mate, [168, 'f8e7 e4f6'])).toBe(
      'White answers Qd8+, and you cannot stop the checkmate any more.',
    );
  });

  it('is a piece that is taken at once, with what the visitor gets for it', () => {
    const free: Said = [330, 'a7a5 e1e7 e8d8 e7d7 d8c8'];
    expect(say(EVERGREEN, free, [0, 'g8g2 g1g2'])).toBe('White takes your knight on e7.');
    expect(say(RUY, [-200, 'f3e5 c6e5 d2d4 e5c6'], [30, 'f1b5 a7a6'])).toBe(
      'Black takes your knight on e5, and you get only a pawn for it.',
    );
  });

  it('is a piece that is lost some moves later', () => {
    const opera = 'rn2kb1r/pp2qppp/2p2n2/4p1B1/2B1P3/1QN5/PPP2PPP/R3K2R b KQkq - 1 9';
    const late: Said = [490, 'e7d7 a1d1 f8d6 e1g1 b8a6 c4a6 b7a6 g5f6 a8b8'];
    expect(say(opera, late, [230, 'e7c7 e1c1'])).toBe(
      'White answers Rd1, and in the end you lose a knight.',
    );
  });

  it('is a piece that cannot be taken back, and the sentence says why', () => {
    const pinned = 'r3k2r/pppq1ppp/1bn5/1B6/8/5N2/PPP2PPP/R2Q1RK1 b kq - 0 12';
    const takes: Said = [600, 'b6d4 d1d4 e8c8 d4g7'];
    expect(say(pinned, takes, [0, 'd7d1 f1d1'])).toBe(
      "White takes your bishop on d4. If your knight on c6 takes back, White's bishop on b5 takes your queen on d7.",
    );
  });

  it('is a piece that was taken before and is not taken back', () => {
    const scandinavian = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
    expect(say(scandinavian, [150, 'a7a6 b1c3'], [30, 'd8d5 b1c3 d5a5'], 'e4d5')).toBe(
      'White has just taken your pawn, and a6 does not take back.',
    );
  });

  it('is explained by a fork or a trapped piece', () => {
    const knightFork = '3q3k/1pp1b1p1/r1n2n2/1Q1bprNp/7P/P1BPP3/1P3PB1/2R1K1NR b K - 4 23';
    const forked: Said = [280, 'd5g2 g5f7 h8h7 f7d8 g2h1'];
    expect(say(knightFork, forked, [-60, 'c6a7 g2d5'])).toBe(
      'The knight on f7 attacks your king on h8 and the queen on d8 at the same time.',
    );
    const englund = 'r1b1kbnr/pppp1ppp/2n5/4P3/8/5N2/PqPBPPPP/RN1QKB1R w KQkq - 0 6';
    const trapped: Said = [-360, 'd2c3 f8b4 c3d2 b2a1'];
    expect(say(englund, trapped, [215, 'b1c3 f8b4 a1b1'])).toBe(
      'Your rook on a1 is attacked and has no safe square to go to.',
    );
  });

  it('is a chance that was there, and the sentence does not say which move it was', () => {
    const fork = 'r1b2rk1/ppp2pp1/1b1p2qp/n2Np3/P1B1P3/2PP1N2/1P3PPP/R2Q1RK1 w - - 1 12';
    const queen: Said = [620, 'd5e7 g8h8 e7g6 f7g6 g1h1'];
    expect(say(fork, [80, 'd1e2 f8e8 c4a2 a5c6 b2b4'], queen)).toBe(
      'You can win a queen here, and this move lets the chance go.',
    );
    const backRank = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1';
    expect(say(backRank, [500, 'g1f1 g7g6'], [{ mate: 1 }, 'd1d8'])).toBe(
      'You can force checkmate here, and this move lets the chance go.',
    );
  });

  it('is a piece that the visitor gives away in a won position, however much that costs', () => {
    const endgame = 'k6r/7p/P4P2/6PP/8/1p6/7K/8 b - - 0 48';
    const wasted: Said = [850, 'h8f8 h2g3 f8f6 g5f6'];
    expect(say(endgame, wasted, [-600, 'b3b2 f6f7'])).toMatch(/you lose a rook/);
  });

  it('names the piece that is taken on the board, and not first what could have been won', () => {
    const knights = 'r5k1/pp2qppp/8/3n4/2B5/5N2/PP3PPP/4Q1K1 w - - 0 24';
    const wins: Said = [250, 'c4d5 e7e1 f3e1 a8d8'];
    expect(say(knights, [0, 'h2h3 e7e1 f3e1 d5f6'], wins)).toBe(
      'You can win a knight here, and this move lets the chance go.',
    );
    expect(say(knights, [-50, 'f3g5 e7g5 h2h4'], wins)).toBe(
      'Black takes your knight on g5, and your advantage is gone.',
    );
    expect(say(knights, [-250, 'e1e7 d5e7 c4b3'], wins)).toBe(
      'You can win a knight here, and this move lets the chance go.',
    );
  });

  it('knows where a pawn stood that is taken in passing', () => {
    const endgame = '3r2k1/5ppp/8/8/4p3/8/3P1PPP/3R2K1 w - - 0 30';
    expect(say(endgame, [-150, 'd2d4 e4d3 g1f1 g8f8'], [0, 'g1f1 g8f8'])).toBe(
      'Black takes your pawn on d4.',
    );
  });

  it('names what the answer takes, even if that is not the whole reason', () => {
    const tango = 'rnbqk2r/1pp2ppp/p2p4/2b5/4P1n1/2N2N2/PPPP1PPP/R1BQKB1R w KQkq - 0 6';
    expect(say(tango, [-20, 'd1e2 c5f2 e1d1'], [340, 'd2d4 c5b4'])).toBe(
      'Black takes your pawn on f2 with check, and your advantage is gone.',
    );
    const attack: Said = [450, 'h5f3 e1e7 e8d8 e7d7 d8c8'];
    expect(say(EVERGREEN, attack, [0, 'g8g2 g1g2'])).toBe(
      'White takes your knight on e7 with check, and now White is clearly better.',
    );
  });

  it('names what the answer attacks, if nothing is taken', () => {
    const italian = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
    expect(say(italian, [-60, 'a2a3 d7d5 e4d5 f6d5'], [40, 'd2d3 f8c5'])).toBe(
      'Black answers d5. It attacks your bishop on c4, and your position gets worse.',
    );
  });

  it('never sounds like praise when nothing is taken', () => {
    const quiet = (before: number, after: number) =>
      say(RUY, [after, 'a2a3 g8f6'], [before, 'f1b5 a7a6']);
    const start = 'You lose nothing at once, but ';
    expect(quiet(700, 250)).toBe(`${start}a part of your advantage is gone.`);
    expect(quiet(250, 100)).toBe(`${start}now you are only a little better.`);
    expect(quiet(150, 0)).toBe(`${start}your advantage is gone.`);
    expect(quiet(30, -40)).toBe(`${start}your position gets worse.`);
    expect(quiet(0, -150)).toBe(`${start}now Black is a little better.`);
    expect(quiet(0, -400)).toBe(`${start}now Black is clearly better.`);
    expect(quiet(-300, -700)).toBe(`${start}now Black is winning.`);
  });

  it('names White when the visitor has Black', () => {
    const black = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2';
    expect(say(black, [300, 'a7a6 g1f3'], [20, 'g8f6 b1c3'])).toBe(
      'You lose nothing at once, but now White is clearly better.',
    );
  });
});

describe('a draw', () => {
  it('has a reason', () => {
    const draw = 'The game is a draw now, because';
    expect(sayDraw('stalemate', 'white')).toBe(`${draw} Black has no legal move left.`);
    expect(sayDraw('stalemate', 'black')).toBe(`${draw} White has no legal move left.`);
    expect(sayDraw('repetition', 'white')).toMatch(/for the third time\.$/);
  });
});

describe('help', () => {
  const help = (fen: string, best: Said) => {
    const facts = factsOf(fen, best, best);
    return ([1, 2, 3] as const).map((level) => sayHelp(level, facts));
  };

  it('asks first, then shows the piece, then the move with its reason', () => {
    const [words, piece, move] = help(RUY, [30, 'f1c4 g8f6 d2d3 f8c5']);
    expect(words).toEqual({
      level: 1,
      text: 'Which of your knights and bishops still stand at home? Bring out the one that helps most.',
    });
    expect(piece).toEqual({ level: 2, square: 'f1', text: 'Look at your bishop on f1.' });
    expect(move).toEqual({
      level: 3,
      square: 'f1',
      uci: 'f1c4',
      text: 'Play Bc4. The bishop goes to c4. It brings a new piece into the game.',
    });
  });

  it('does not give the move away in the first words', () => {
    const quiet = 'r2q1rk1/ppp2ppp/2npbn2/2b1p3/2B1P3/2NPBN2/PPP2PPP/R2Q1RK1 w - - 0 8';
    const [words] = help(quiet, [20, 'h2h3 h7h6 a2a3 a7a6']);
    expect(words.text).toBe('What would Black like to do next, and which move makes that harder?');
  });

  it('says nothing twice', () => {
    const play = (fen: string, best: Said) => help(fen, best)[2].text;
    expect(play('6k1/5pp1/7p/8/8/8/5PPP/3RK3 w - - 0 1', [500, 'd1d8 g8h7'])).toBe(
      'Play Rd8+. The rook goes to d8 with check.',
    );
    expect(play('2b1k3/8/8/8/4N3/8/8/4K3 w - - 0 1', [300, 'e4d6 e8e7 d6c8'])).toBe(
      "Play Nd6+. The knight goes to d6 with check. It attacks Black's bishop on c8.",
    );
    expect(play('4k3/8/8/3q4/8/8/8/3QK3 w - - 0 1', [900, 'd1d5'])).toBe(
      'Play Qxd5. The queen takes the queen on d5.',
    );
    expect(play('3rk3/8/8/3q4/8/8/8/3QK3 w - - 0 1', [-500, 'd1d5 d8d5'])).toBe(
      "Play Qxd5. It trades your queen for Black's queen on d5.",
    );
  });

  it('knows castling', () => {
    const castling = 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
    const [, piece, move] = help(castling, [30, 'e1g1 g8f6 d2d3 e8g8']);
    expect(piece.text).toBe('Look at your king on e1.');
    expect(move.text).toMatch(/^Play O-O\. White castles kingside/);
  });
});
