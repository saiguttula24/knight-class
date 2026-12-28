import { aimOf, between, goOn, isPossible, missingFor } from './aim';
import { DISCOVERED, FORK } from './samples';
import { seePattern } from './sight';

const FORKING = seePattern(FORK.fen, FORK.best, 'fork')!;
/** The same position one move earlier: the pawn is still on d2. */
const EARLIER = FORK.fen.replace('3PP3', '4P3').replace('PPP1BPPP', 'PPPPBPPP');

describe('a plan', () => {
  it('goes on from the new square when the piece has come closer', () => {
    const aim = aimOf(FORKING, { from: 'd2', to: 'd4' });
    expect(aim).toMatchObject({ from: 'd2', to: 'd5', targets: ['e6', 'c6'] });
    expect(goOn(aim, EARLIER)).toBe(aim);
    expect(goOn(aim, FORK.fen)).toMatchObject({ from: 'd4', to: 'd5', targets: ['e6', 'c6'] });
  });

  it('is over when a piece that it needs is gone', () => {
    const aim = aimOf(seePattern(DISCOVERED.fen, DISCOVERED.best, 'discovered-attack')!);
    expect(isPossible(aim, DISCOVERED.fen)).toBe(true);
    const withoutBishop = DISCOVERED.fen.replace('PPP1NPBP', 'PPP1NP1P');
    expect(isPossible(aim, withoutBishop)).toBe(false);
    expect(missingFor(aim, withoutBishop)).toEqual([{ square: 'g2', isWhite: true, kind: 'b' }]);
  });

  it('is over when another piece of the pupil stands on the square', () => {
    const blocked = FORK.fen.replace('/8/3PP3/', '/3N4/3PP3/');
    expect(isPossible(aimOf(FORKING), blocked)).toBe(false);
  });
});

describe('the squares between two others', () => {
  it('are those on the line, and none for a knight', () => {
    expect(between('g2', 'c6')).toEqual(['f3', 'e4', 'd5']);
    expect(between('e8', 'e6')).toEqual(['e7']);
    expect(between('g1', 'f3')).toEqual([]);
  });
});
