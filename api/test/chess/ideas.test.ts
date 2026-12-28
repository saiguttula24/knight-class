import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { describeLine } from '../../src/chess';
import type { Color, Idea, Line, Score } from '../../src/contract';

const line = (fen: string, moves: string, score: Score | number): Line => {
  const side: Color = fen.split(' ')[1] === 'w' ? 'white' : 'black';
  return describeLine(fen, moves.split(' '), 'better', typeof score === 'number' ? { cp: score } : score, side);
};
const ideas = ({ ideas: found }: Line): Idea[] => found.map(({ idea }) => idea);
const text = ({ ideas: found }: Line, wanted: Idea): string | undefined => found.find(({ idea }) => idea === wanted)?.text;

describe('mate', () => {
  test('on the back row', () => {
    const mate = line('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', 'd1d8', { mate: 1 });
    assert.deepEqual(ideas(mate), ['mate', 'back-rank']);
    assert.match(text(mate, 'back-rank') ?? '', /Black's king on g8 cannot leave its back row, because its own pieces stand in the way/);
    assert.equal(mate.material, undefined);
  });

  test("in Morphy's opera game is not a back-rank mate, because the squares in front are open", () => {
    const opera = line('4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16', 'b3b8 d7b8 d1d8', { mate: 2 });
    assert.deepEqual(ideas(opera), ['mate', 'check']);
  });

  test('with a knight, when the own pieces leave the king no room', () => {
    const smothered = line('6rk/6pp/7N/8/8/8/8/6K1 w - - 0 1', 'h6f7', { mate: 1 });
    assert.equal(text(smothered, 'mate'), "White's knight on f7 gives checkmate. Black's king has no room, because its own pieces stand all around it.");
  });

  test('with the double check that Réti found', () => {
    const reti = line('rnb1kb1r/pp3ppp/2p5/4q3/4n3/3Q4/PPPB1PPP/2KR1BNR w kq - 0 9', 'd3d8 e8d8 d2g5 d8c7 g5d8', { mate: 3 });
    assert.deepEqual(ideas(reti), ['mate', 'double-check', 'discovered-attack', 'check']);
    assert.match(text(reti, 'double-check') ?? '', /Bg5\+ is a double check: the rook on d1 and the bishop on g5 attack Black's king/);
  });

  test('after the piece that guarded the square is gone', () => {
    const gone = line('5rk1/pp3ppp/5n2/6B1/8/3Q4/PPB2PPP/6K1 w - - 0 1', 'g5f6 g7f6 d3h7', { mate: 2 });
    assert.equal(text(gone, 'removes-defender'), "Black's knight on f6 protects the pawn on h7. When it is gone, Qxh7# is possible.");
  });

  test('that is known but not shown to the end', () => {
    const known = line('6k1/8/6K1/8/8/8/8/7R w - - 0 1', 'h1h2 g8f8', { mate: 4 });
    assert.equal(text(known, 'mate'), 'White can force checkmate in 4 moves.');
  });
});

describe('a fork', () => {
  test('counts when it wins one of the two pieces', () => {
    const fork = line('r3k3/8/8/1N6/8/8/7P/4K3 w - - 0 1', 'b5c7 e8d7 c7a8', 400);
    assert.deepEqual(ideas(fork), ['fork', 'wins-material', 'check']);
    assert.equal(text(fork, 'fork'), "White's knight on c7 attacks Black's king on e8 and the rook on a8 at the same time. That is a fork.");
    assert.equal(fork.material, 'White wins a rook.');
  });

  test('does not count when the knight is simply taken', () => {
    const taken = line('r3k3/8/3b4/1N6/8/8/8/4K3 w - - 0 1', 'b5c7 d6c7', -800);
    assert.deepEqual(ideas(taken), ['hanging-piece', 'wins-material']);
    assert.equal(taken.material, 'Black wins a knight.');
  });

  test('does not count when both pieces are protected and nothing is won', () => {
    const quiet = line('4k3/3p1p2/2n3b1/8/8/5N2/8/4K3 w - - 0 1', 'f3e5 c6e5', -600);
    assert.ok(!ideas(quiet).includes('fork'));
    const harmless = line('4k3/1p1p1p2/2p3p1/8/8/5N2/8/4K3 w - - 0 1', 'f3e5 e8e7 e5f3', -100);
    assert.deepEqual([ideas(harmless), harmless.material], [[], undefined]);
  });
});

describe('a pin', () => {
  test('counts when the pinned piece is won because it may not run away', () => {
    const pinned = line('4k3/8/2n5/1B6/3P4/8/8/4K3 w - - 0 1', 'd4d5 e8d7 d5c6 d7c7', 450);
    assert.match(text(pinned, 'pin') ?? '', /^Black's knight on c6 is pinned to the king on e8 by White's bishop on b5, so it may not move away\.$/);
    assert.equal(pinned.material, 'White wins a knight.');
  });

  test('counts when a pinned piece cannot take back', () => {
    const stuck = line('4k3/4b3/5n2/6B1/8/8/4Q3/4K3 w - - 0 1', 'g5f6 e8f7', 1200);
    assert.equal(text(stuck, 'pin'), "Black's bishop on e7 cannot take back on f6. It is pinned to the king on e8 by White's queen on e2.");
  });

  test('does not count when nobody uses it', () => {
    const spanish = line('r1bqkbnr/ppp2ppp/2np4/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 4', 'f1b5 c8d7 e1g1 g8f6 f1e1', 30);
    assert.deepEqual([ideas(spanish), spanish.material], [[], undefined]);
  });
});

describe('attacks along a line', () => {
  test('a skewer wins the piece behind', () => {
    const skewer = line('4k2r/8/8/8/8/8/8/R3K3 w - - 0 1', 'a1a8 e8d7 a8h8', 500);
    assert.deepEqual(ideas(skewer), ['skewer', 'wins-material', 'check']);
    assert.match(text(skewer, 'skewer') ?? '', /attacks Black's king on e8\. When the king moves away, the rook on h8 behind it is lost/);
  });

  test('a discovered attack comes from the piece behind', () => {
    const discovered = line('rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5', 'f3e5 d6e5 d1g4', 225);
    assert.equal(text(discovered, 'discovered-attack'), "White's knight moves from f3 and opens the line from the queen on d1 to Black's bishop on g4. That is a discovered attack.");
    assert.equal(discovered.material, 'White wins a pawn.');
  });
});

describe('pieces that are lost', () => {
  test('a piece without protection', () => {
    const free = line('4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1', 'd1d5', 500);
    assert.equal(text(free, 'hanging-piece'), "Black's knight on d5 is attacked by White's rook on d1 and not protected.");
  });

  test('a piece that is only bait wins nothing for the one who takes it', () => {
    const elephant = line('r1bqkb1r/pppn1ppp/5n2/3p2B1/3P4/2N5/PP2PPPP/R2QKBNR w KQkq - 0 6', 'c3d5 f6d5 g5d8 f8b4 d1d2 b4d2 e1d2 e8d8', -480);
    assert.equal(elephant.material, 'Black wins a knight for a pawn.');
    assert.doesNotMatch(text(elephant, 'hanging-piece') ?? '', /Black's pawn/);
  });

  test("a trapped piece, as in the Noah's ark trap", () => {
    const fen = 'r1bqkbnr/5ppp/p2p4/1pp5/4P3/1BQ5/PPP2PPP/RNB1K2R b KQkq - 1 9';
    const taken = line(fen, 'c5c4 e1g1 c4b3 a2b3', -300);
    assert.equal(text(taken, 'trapped-piece'), "White's bishop on b3 is attacked and has no safe square to go to. It is trapped.");
    assert.deepEqual(ideas(line(fen, 'c5c4', -300)), ['trapped-piece']);
  });

  test('a piece that can still go to safety is not trapped', () => {
    const free = line('r1bqkbnr/5ppp/p2p4/1pp5/4P3/PBQ5/1PP2PPP/RNB1K2R b KQkq - 1 9', 'c5c4 b3a2', 0);
    assert.deepEqual(ideas(free), []);
  });

  test('a new queen', () => {
    const queen = line('8/P5k1/8/8/8/8/6K1/8 w - - 0 1', 'a7a8q g7f6', 900);
    assert.deepEqual(ideas(queen), ['promotion', 'wins-material']);
    assert.equal(queen.material, 'White gets a new queen.');
  });
});

describe('counting material', () => {
  test('waits until an exchange is over', () => {
    const trade = 'r1bqkb1r/pppp1ppp/2n2n2/4N3/4P3/2N5/PPPP1PPP/R1BQKB1R b KQkq - 0 4';
    assert.equal(line(trade, 'c6e5', -300).material, 'Black wins a knight.');
    const half = line('4k3/2p5/3p4/4n3/8/8/4R3/4K3 w - - 0 1', 'e2e5', -500);
    assert.deepEqual([half.material, half.ideas], [undefined, []]);
    assert.equal(line('4k3/2p5/3p4/4n3/8/8/4R3/4K3 w - - 0 1', 'e2e5 d6e5', -500).material, 'Black wins a rook for a knight.');
  });

  test('sees nothing won when equal pieces are traded', () => {
    assert.equal(line('3rk3/8/8/8/8/8/8/3RK3 w - - 0 1', 'd1d8 e8d8', 0).material, undefined);
    assert.equal(line('4k3/4p3/5n2/6B1/8/8/8/4K3 w - - 0 1', 'g5f6 e7f6', 0).material, undefined);
  });

  test('names the piece that is lost, not the one that was traded before', () => {
    const tradeThenTrap = line('r2qr1k1/ppp2p1p/3p1pbB/2b1pN2/2BnP1P1/3P3P/PPP2P2/R2QK2R b KQ - 4 13', 'd4f5 g4f5 c7c6 c4b3 d6d5 f5g6 h7g6', 518);
    assert.equal(tradeThenTrap.material, 'White wins a bishop for a pawn.');
  });

  test('does not call it a win when the engine sees the other side ahead', () => {
    const queenSacrifice = line('r3r1k1/pp3pbp/1qp1b1p1/2B5/2BP4/Q1n2N2/P4PPP/3R1K1R w - - 4 18', 'c5b6 e6c4 f1g1 c3e2 g1f1 e2d4 f1g1 d4e2 g1f1 e2c3 f1g1 a7b6', -650);
    assert.deepEqual([queenSacrifice.material, queenSacrifice.ideas], [undefined, []]);
  });

  test('believes in it when the winner is far ahead, although the score grows more slowly than the count', () => {
    const freeQueen = line('r4k2/1pp2p2/p2b1p2/3P4/b6p/P4P1P/1qP1NP2/1R1Q1R1K w - - 0 21', 'b1b2 a4d7 b2b7 d7h3 f1e1 a8e8', 760);
    assert.equal(freeQueen.material, 'White wins a queen.');
    assert.equal(text(freeQueen, 'hanging-piece'), "Black's queen on b2 is attacked by White's rook on b1 and not protected.");
  });

  test('ends the line where everything is settled', () => {
    const long = line('4k3/pppppppp/8/3n4/8/8/PPPPPPPP/3RK3 w - - 0 1', 'c2c4 d5b4 a2a3 b4c6 b2b4 a7a6 d2d4 e7e6 e2e3 f7f5 g2g3 g7g6 h2h3 h7h6', 100);
    assert.ok(long.moves.length <= 6);
    assert.equal(long.material, undefined);
  });
});
