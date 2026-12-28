import type { Explanation, MomentFacts } from '../../../../api/src/contract';
import { takeFacts, takeLesson } from './merge';
import { facts, lesson } from './samples';

const first = facts({ ply: 28 });
const second = facts({ ply: 40, mark: '?' });
const explain = (one: MomentFacts): Explanation => ({
  ply: one.ply,
  title: 'again',
  hint: 'again',
  problem: '',
  better: '',
  remember: '',
  tried: [],
  by: 'engine',
});

describe('the lesson while the coach is writing', () => {
  it('takes the facts of the server for moments the pupil has not touched', () => {
    const fromServer = facts({ ply: 28, balance: 'Seen by the server.' });

    const merged = takeFacts(lesson([first, second]), [fromServer], () => true, explain);

    expect(merged.moments[0].facts).toBe(fromServer);
    expect(merged.moments[0].explanation.title).toBe('again');
    expect(merged.moments[1].facts).toBe(second);
  });

  it('leaves a moment alone that the pupil is working on', () => {
    const fromServer = facts({ ply: 28, balance: 'Seen by the server.' });

    const merged = takeFacts(
      lesson([first, second]),
      [fromServer],
      (index) => index !== 0,
      explain,
    );

    expect(merged.moments[0].facts).toBe(first);
    expect(merged.moments[0].explanation.title).toBe('engine title');
  });

  it("puts the coach's words in the place of the code's, moment by moment", () => {
    const merged = takeLesson(lesson([first, second]), lesson([first, second], 'coach'));

    expect(merged.moments.map(({ explanation }) => explanation.by)).toEqual(['coach', 'coach']);
    expect(merged).toMatchObject({
      summary: 'coach summary',
      practice: 'coach practice',
      model: 'a-model',
      steps: ['Looked at the moments'],
    });
  });

  it("keeps the code's words for a moment that the coach left out", () => {
    const merged = takeLesson(lesson([first, second]), lesson([second], 'coach'));

    expect(merged.moments.map(({ explanation }) => explanation.by)).toEqual(['engine', 'coach']);
    expect(merged.moments).toHaveLength(2);
  });

  it('holds the words back for the moment whose explanation the pupil is reading', () => {
    const merged = takeLesson(lesson([first, second]), lesson([first, second], 'coach'), 28);

    expect(merged.moments.map(({ explanation }) => explanation.by)).toEqual(['engine', 'coach']);
    expect(merged.summary).toBe('coach summary');
  });

  it('keeps the order of the game', () => {
    const merged = takeLesson(lesson([first, second]), lesson([second, first], 'coach'));

    expect(merged.moments.map(({ facts: one }) => one.ply)).toEqual([28, 40]);
  });
});
