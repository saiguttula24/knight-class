import type { Habit, Pupil } from '../contract';
import { writeNote } from './note';

const now = Date.UTC(2026, 11, 28, 17);
const write = (chances: number, seen: number, pupil: Pupil = 'you', games?: number) => {
  const habits: Habit[] = [{ pattern: 'fork', chances, seen }];
  return writeNote({ pupil, habits, pattern: 'fork', now, games });
};

describe('the note', () => {
  it('begins with the prediction and gives the numbers behind it', () => {
    expect(write(9, 3, 'you', 12)).toEqual({
      pupil: 'you',
      pattern: 'fork',
      willSee: false,
      text: 'You will overlook the fork at first. In your last 12 games you had 9 chances for a fork, and you saw 3.',
      writtenAt: '2026-12-28T17:00:00.000Z',
    });
  });

  it('expects that the pupil sees the chance after about half of them were seen', () => {
    const expected = [
      [9, 3, false],
      [10, 4, false],
      [11, 5, true],
      [8, 4, true],
      [5, 5, true],
    ] as const;
    for (const [chances, seen, willSee] of expected) {
      const note = write(chances, seen);
      expect(note.willSee).toBe(willSee);
      expect(note.text).toContain(
        willSee ? 'You will see the fork.' : 'You will overlook the fork',
      );
    }
  });

  it('says how little it knows after only a few chances', () => {
    expect(write(2, 1, 'you', 12).text).toBe(
      'You will see the fork. In your last 12 games you had only 2 chances for a fork, and you saw 1. So this is not much more than a guess.',
    );
    expect(write(1, 0, 'you', 12).text).toBe(
      'You will overlook the fork at first. In your last 12 games you had only one chance for a fork, and you overlooked it. So this is not much more than a guess.',
    );
  });

  it('says that it only guesses if there was no chance', () => {
    expect(write(0, 0, 'you', 12)).toMatchObject({
      willSee: false,
      text: 'You will overlook the fork at first. This is only a guess, because I found no chance for a fork in your last 12 games.',
    });
  });

  it('speaks about the practice player as somebody else', () => {
    expect(write(9, 3, 'practice', 12).text).toBe(
      'The practice player will overlook the fork at first. In its last 12 games it had 9 chances for a fork, and it saw 3.',
    );
  });

  it('finds words for all of them and none of them', () => {
    expect(write(5, 5).text).toContain(
      'In your last games you had 5 chances for a fork, and you saw all of them.',
    );
    expect(write(5, 0).text).toContain('and you overlooked all of them.');
    expect(write(2, 2).text).toContain('and you saw both of them.');
  });

  it('writes the name of a pattern like a person', () => {
    const habits: Habit[] = [{ pattern: 'discovered-attack', chances: 4, seen: 1 }];
    const { text } = writeNote({ pupil: 'you', habits, pattern: 'discovered-attack', now });
    expect(text).toBe(
      'You will overlook the discovered attack at first. In your last games you had 4 chances for a discovered attack, and you saw 1.',
    );
  });
});
