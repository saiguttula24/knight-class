import {
  addGame,
  answer,
  beginGame,
  explain,
  finishReading,
  hasEnough,
  helpMore,
  isPupilToMove,
  isRight,
  MOST_MOVES,
  movePupil,
  open,
  picturesOf,
  type Playing,
  positionOf,
  putBack,
  refuse,
  see,
  startReading,
  tryMove,
  walk,
} from './course';
import { CHANCE, habit, LEAD, OFFER, playedGame, START, written } from './samples';

const begin = (willSee = false) => beginGame(written(willSee));
/** The game until the chance is on the board */
const offered = (willSee = false): Playing => {
  const first = answer(movePupil(begin(willSee), 'd2d3'), LEAD) as Playing;
  return answer(movePupil(first, 'f3g5'), OFFER) as Playing;
};
const overlooked = () => putBack(movePupil(offered(), 'e1g1'), CHANCE);

describe('reading the games', () => {
  it('collects one game after the other and knows the next goal only at the end', () => {
    const read = { game: playedGame(), line: [50], chances: [] };
    const course = addGame(startReading('you', [playedGame()]), read);
    expect(course.read).toEqual([read]);
    expect(course.result).toBeUndefined();
    expect(finishReading(course, [habit()], 'fork').result).toEqual({
      habits: [habit()],
      goal: 'fork',
    });
  });

  it('has enough after ten chances, but reads all games of the practice player', () => {
    const chance = {
      pattern: 'fork',
      ply: 9,
      fen: '',
      best: '',
      played: '',
      wasSeen: true,
    } as const;
    const read = { game: playedGame(), line: [50], chances: Array(5).fill(chance) };
    const twice = (pupil: 'you' | 'practice') =>
      addGame(addGame(startReading(pupil, [playedGame()]), read), read);
    expect(hasEnough(addGame(startReading('you', [playedGame()]), read))).toBe(false);
    expect(hasEnough(twice('you'))).toBe(true);
    expect(hasEnough(twice('practice'))).toBe(false);
  });
});

describe('the game', () => {
  it('begins where the opening ends, with the pupil to move', () => {
    expect(positionOf(begin())).toBe(START.fen);
    expect(isPupilToMove(begin())).toBe(true);
  });

  it('waits for the opponent after a move of the pupil', () => {
    const course = movePupil(begin(), 'd2d3');
    expect(course.moves.map(({ san }) => san)).toEqual(['d3']);
    expect(isPupilToMove(course)).toBe(false);
  });

  it('keeps the thought behind every answer', () => {
    const course = offered();
    expect(course.moves.map(({ san }) => san)).toEqual(['d3', 'Bc5', 'Ng5', 'h6']);
    expect(course.thoughts.map(({ kind }) => kind)).toEqual(['lead', 'offer']);
    expect(course.chance).toBe(CHANCE);
  });

  it('ends without a chance if none has come within fourteen moves', () => {
    let course = begin();
    const knights = [
      ['b1c3', 'f6g8'],
      ['c3b1', 'g8f6'],
    ];
    for (let move = 1; move < MOST_MOVES; move++) {
      const [mine, theirs] = knights[(move + 1) % 2];
      const next = answer(movePupil(course, mine), { ...LEAD, uci: theirs });
      expect(next.step).toBe('playing');
      course = next as Playing;
    }
    expect(answer(movePupil(course, 'c3b1'), { ...LEAD, uci: 'g8f6' }).step).toBe('no-chance');
  });
});

describe('an overlooked chance', () => {
  it('puts the piece back, and the pupil can look again', () => {
    const course = overlooked();
    expect(positionOf(course)).toBe(positionOf(offered()));
    expect(isPupilToMove(course)).toBe(true);
  });

  it('helps in three steps and not further', () => {
    let course = overlooked();
    for (let times = 0; times < 5; times++) course = helpMore(course);
    expect(course.help).toBe(3);
  });

  it('shows a try on the board and takes it back if it is another wrong one', () => {
    const tried = tryMove(overlooked(), 'd1h5');
    expect(positionOf(tried)).toMatch(/NQ/);
    expect(isPupilToMove(tried)).toBe(false);
    const back = refuse(tried, 'After Qh5, the chance is gone.');
    expect(positionOf(back)).toBe(positionOf(offered()));
    expect(back.remark).toBe('After Qh5, the chance is gone.');
  });

  it('does not count as seen if the pupil finds it later', () => {
    const course = see(tryMove(overlooked(), 'g5f7'), CHANCE);
    expect(course.wasSeen).toBe(false);
    expect(course.moves.at(-1)?.san).toBe('Nxf7');
  });
});

describe('the note', () => {
  const endings: [willSee: boolean, isSeen: boolean, isRight: boolean][] = [
    [true, true, true],
    [true, false, false],
    [false, true, false],
    [false, false, true],
  ];
  it.each(endings)('expects %s, the pupil sees it: %s, so it was right: %s', (...ending) => {
    const [willSee, isSeen, wasRight] = ending;
    const game = offered(willSee);
    const seen = isSeen
      ? see(movePupil(game, 'g5f7'), CHANCE)
      : see(tryMove(putBack(movePupil(game, 'e1g1'), CHANCE), 'g5f7'), CHANCE);
    expect(isRight(open(seen))).toBe(wasRight);
  });
});

describe('the explanation', () => {
  const explained = () => explain(open(see(movePupil(offered(), 'g5f7'), CHANCE)));

  it('shows every move of the opponent with its thought, and the chance at the end', () => {
    const pictures = picturesOf(explained());
    expect(pictures.map(({ move }) => move.san)).toEqual(['Bc5', 'h6', 'Nxf7']);
    expect(pictures.map(({ thought }) => thought?.san)).toEqual(['Bc5', 'h6', undefined]);
  });

  it('walks forward and back and stops at both ends', () => {
    const course = explained();
    expect(walk(course, -1).index).toBe(0);
    expect(walk(course, 1).index).toBe(1);
    expect(walk(course, 9).index).toBe(2);
    expect(positionOf(walk(course, 9))).toBe(course.moves.at(-1)?.fen);
  });
});
