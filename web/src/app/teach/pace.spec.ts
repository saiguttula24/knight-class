import { Pace } from './pace';

describe('the time the opponent takes', () => {
  /** From the move of the pupil to the answer */
  const timeOf = (pace: Pace, spent: number) => spent + pace.rest(spent);

  it('is at least that of a person, also if the answer is there at once', () => {
    expect(timeOf(new Pace(() => 0), 0)).toBeGreaterThanOrEqual(700);
  });

  it('is the same for a fast offer and for the slow moves before it', () => {
    const pace = new Pace(() => 0.5);
    const slow = timeOf(pace, 1400);
    expect(timeOf(pace, 300)).toBe(slow);
    expect(timeOf(pace, 900)).toBe(slow);
  });

  it('does not make the whole game slow after one very slow search', () => {
    const pace = new Pace(() => 1);
    expect(pace.rest(6000)).toBe(0);
    expect(timeOf(pace, 300)).toBeLessThanOrEqual(3000);
  });

  it('is not exactly the same for every move', () => {
    expect(timeOf(new Pace(() => 1), 0)).toBeGreaterThan(timeOf(new Pace(() => 0), 0));
  });
});
