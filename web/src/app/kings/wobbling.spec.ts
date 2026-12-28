import type { KeptKing } from './memory';
import { keptKing } from './samples';
import { findWobbling, recall, startOfDay, winBack } from './wobbling';

/** In the calendar of the visitor, whatever the time zone of this computer is */
const at = (day: number, hour = 20, month = 11): number =>
  new Date(2026, month, day, hour).getTime();
const wobbles = (king: KeptKing, now: number) => findWobbling([king], now).length > 0;

const won = winBack(keptKing('one'), 'mate', at(1));

describe('a king that was won back', () => {
  it('stands, and wobbles for the first time on the next day', () => {
    expect(won).toMatchObject({ wonBackAt: at(1), ending: 'mate', remembered: 0 });
    expect(wobbles(won, at(1, 23))).toBe(false);
    expect(wobbles(won, at(2, 0))).toBe(true);
  });

  it('wobbles on another day of the calendar, not after 24 hours', () => {
    const late = winBack(keptKing('late'), 'mate', at(1, 23));
    expect(wobbles(late, at(2, 7))).toBe(true);
  });

  it('keeps what it has if it is won once more', () => {
    const again = winBack(recall(won, true, at(2)), 'gave-up', at(3));
    expect(again).toMatchObject({ wonBackAt: at(1), remembered: 1, ending: 'gave-up' });
  });

  it('wobbles after 1, 3, 7 and 21 days, and then stands firm forever', () => {
    let king = won;
    let day = 1;
    for (const pause of [1, 3, 7, 21]) {
      expect(wobbles(king, at(day + pause, 0) - 1)).toBe(false);
      day += pause;
      expect(wobbles(king, at(day, 0))).toBe(true);
      king = recall(king, true, at(day));
    }
    expect(king).toMatchObject({ remembered: 4, wobblesAt: undefined });
    expect(wobbles(king, at(1, 0, 24))).toBe(false);
  });

  it('wobbles again tomorrow if the move was not found, and loses nothing', () => {
    const second = recall(won, true, at(2));
    const missed = recall(second, false, at(5));
    expect(missed).toMatchObject({ remembered: 1, wonBackAt: at(1) });
    expect([wobbles(missed, at(5, 23)), wobbles(missed, at(6, 0))]).toEqual([false, true]);
    expect(recall(missed, true, at(6)).wobblesAt).toBe(startOfDay(at(13)));
  });

  it('does not wobble as long as nobody knows its key move', () => {
    const early = winBack(keptKing('early', { look: 'waiting', point: undefined }), 'mate', at(1));
    expect(wobbles(early, at(9))).toBe(false);
  });

  it('counts an answer only while it wobbles', () => {
    const answered = recall(won, true, at(2));
    expect(recall(answered, true, at(2, 21))).toBe(answered);
  });

  it('is not confused by the days on which the clocks change', () => {
    for (const month of [2, 9]) {
      for (let day = 1; day <= 31; day++) {
        expect(startOfDay(at(day, 23, month), 1)).toBe(at(day + 1, 0, month));
      }
    }
  });
});

describe('many kings that would wobble', () => {
  const kings = Array.from({ length: 12 }, (_, index) =>
    winBack(keptKing(`${index + 1}`), 'mate', at(12 - index)),
  );
  const idsAt = (shelf: KeptKing[], now: number) =>
    findWobbling(shelf, now).map(({ game }) => game.id);
  const answer = (shelf: KeptKing[], id: string, now: number) =>
    shelf.map((king) => (king.game.id === id ? recall(king, true, now) : king));

  it('are three at most, also after a month, and the one that has waited longest comes first', () => {
    expect(idsAt(kings, at(3))).toEqual(['12', '11']);
    expect(idsAt(kings, at(31))).toEqual(['12', '11', '10']);
  });

  it('are three a day: whoever has steadied them is done until tomorrow', () => {
    let shelf = kings;
    for (const left of [['11', '10'], ['10'], []]) {
      shelf = answer(shelf, idsAt(shelf, at(31))[0], at(31));
      expect(idsAt(shelf, at(31, 23))).toEqual(left);
    }
    expect(idsAt(shelf, at(32))).toEqual(['9', '8', '7']);
  });
});
