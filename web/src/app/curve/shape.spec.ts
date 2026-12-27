import { drawShare, indexAt, placeSigns } from './shape';

describe('the curve of who was winning', () => {
  it('draws one column for every position', () => {
    expect(drawShare([50, 60, 20])).toEqual({ path: 'M0,100V50H1V40H2V80H3V100Z', reached: 3 });
  });

  it('grows with the analysis and stops at the first position without a number', () => {
    expect(drawShare([50, 55, undefined, 70]).reached).toBe(2);
    expect(drawShare([50, 55, undefined, 70]).path).toBe('M0,100V50H1V45H2V100Z');
  });

  it('draws nothing before the engine has started', () => {
    expect(drawShare([])).toEqual({ path: '', reached: 0 });
    expect(drawShare([undefined, undefined])).toEqual({ path: '', reached: 0 });
  });
});

describe('the curve as a slider', () => {
  it('finds the position under the pointer', () => {
    expect(indexAt(0, 400, 40)).toBe(0);
    expect(indexAt(205, 400, 40)).toBe(20);
  });

  it('stays inside the game when the pointer leaves the curve', () => {
    expect(indexAt(-30, 400, 40)).toBe(0);
    expect(indexAt(900, 400, 40)).toBe(39);
  });
});

describe('the signs above the curve', () => {
  it('stand over their moves if there is room', () => {
    expect(placeSigns([100, 300], 40, 400)).toEqual([80, 280]);
  });

  it('move apart when two moments are neighbours', () => {
    expect(placeSigns([200, 210], 40, 400)).toEqual([180, 220]);
  });

  it('do not leave the curve at its ends', () => {
    expect(placeSigns([5, 395], 40, 400)).toEqual([0, 360]);
    expect(placeSigns([390, 398], 40, 400)).toEqual([320, 360]);
  });
});
