import type { Topic } from '../../../../api/src/chess/lesson/topic';
import { findHabits } from './habits';
import { keptKing, lostGame } from './samples';

const withTopics = (...topics: Topic[]) =>
  topics.map((topic, index) => keptKing(`${index}`, { topic }));

describe('what knocks the kings over most', () => {
  it('is said as soon as four games show it', () => {
    const three = withTopics('unsafe-square', 'left-post', 'ignored-danger', 'fork', 'position');
    expect(findHabits(three)).toEqual([]);
    const four = [...three, keptKing('one more', { topic: 'trapped-piece' })];
    expect(findHabits(four)).toEqual([{ text: 'A piece left in danger', count: 4, of: 6 }]);
  });

  it('starts with the most frequent reason', () => {
    const kings = [
      ...withTopics('missed-mate', 'missed-win', 'missed-win', 'missed-win'),
      ...withTopics('fork', 'pin', 'fork', 'skewer', 'fork'),
    ];
    expect(findHabits(kings).map(({ text, count }) => [text, count])).toEqual([
      ['A fork, a pin or another trick', 5],
      ['A chance that was not taken', 4],
    ]);
  });

  it('knows the clock', () => {
    const { point } = keptKing('any');
    const late = {
      topic: undefined,
      point: { ...point!, kind: 'time' as const, facts: undefined },
    };
    const kings = ['1', '2', '3', '4'].map((id) => keptKing(id, late));
    expect(findHabits(kings)[0]).toMatchObject({ text: 'The clock, with the game still open' });
  });

  it('says nothing about moves that were only not the best ones', () => {
    expect(findHabits(withTopics(...Array<Topic>(9).fill('position')))).toEqual([]);
  });

  it('counts lost games of the visitor and nothing else', () => {
    const others = [
      keptKing('5', { game: lostGame('5', { result: 'drawn' }) }),
      keptKing('6', { isGuest: true }),
      keptKing('7', { look: 'waiting', topic: undefined, point: undefined }),
    ];
    const lost = withTopics('fork', 'fork', 'fork');
    expect(findHabits([...lost, ...others])).toEqual([]);
    expect(findHabits([...lost, ...others, keptKing('8', { topic: 'fork' })])).toEqual([
      { text: 'A fork, a pin or another trick', count: 4, of: 4 },
    ]);
  });
});
