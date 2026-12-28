import {
  answer,
  beginGame,
  explain,
  movePupil,
  open,
  type Playing,
  putBack,
  see,
  tryMove,
} from './course';
import { CHANCE, habit, LEAD, OFFER, playedGame, START, written } from './samples';
import {
  sayCount,
  sayEnding,
  sayGame,
  sayGoal,
  sayIdea,
  sayLastMove,
  sayOthers,
  sayPattern,
  sayPlace,
  sayScore,
  saySeen,
} from './words';

const offered = (willSee: boolean): Playing => {
  const first = answer(movePupil(beginGame(written(willSee)), 'd2d3'), LEAD) as Playing;
  return answer(movePupil(first, 'f3g5'), OFFER) as Playing;
};
const seen = (willSee = false) => open(see(movePupil(offered(willSee), 'g5f7'), CHANCE));
const overlooked = (willSee = false) =>
  open(see(tryMove(putBack(movePupil(offered(willSee), 'e1g1'), CHANCE), 'g5f7'), CHANCE));

describe('what was found in the games', () => {
  it('counts the chances and says how many were seen', () => {
    expect(sayCount(habit(), 'you')).toEqual(['9 chances for a fork.', 'You saw 3.']);
    expect(sayCount(habit({ seen: 0 }), 'you')[1]).toBe('You saw none.');
    expect(sayCount(habit({ seen: 9 }), 'you')[1]).toBe('You saw all of them.');
  });

  it('has its own words for a single chance and for none', () => {
    expect(sayCount(habit({ chances: 1, seen: 0 }), 'you')).toEqual([
      '1 chance for a fork.',
      'You overlooked it.',
    ]);
    expect(sayCount(habit({ chances: 0, seen: 0 }), 'you')[0]).toBe('No chance for a fork.');
  });

  it('promises one more chance only if there was one', () => {
    expect(sayGoal(habit())).toMatch(/^I will try to give you one more\./);
    expect(sayGoal(habit({ chances: 0, seen: 0 }))).toMatch(/^I will try to give you one\./);
  });

  it('never talks about the simulated player as if it were the visitor', () => {
    expect(sayCount(habit(), 'practice')[1]).toBe('It saw 3.');
    expect(sayCount(habit({ chances: 1, seen: 0 }), 'practice')[1]).toBe('It was overlooked.');
  });

  it('names the other patterns only if there was a chance for them', () => {
    const pins = habit({ pattern: 'pin', chances: 4, seen: 1 });
    const none = habit({ pattern: 'discovered-attack', chances: 0, seen: 0 });
    expect(sayOthers([habit(), pins, none], 'fork')).toBe(
      'Also in these games: 4 chances for a pin, 1 seen.',
    );
    expect(sayOthers([habit(), none], 'fork')).toBe('');
  });

  it('counts the chances of one game for people who cannot see the dots', () => {
    const chance = {
      pattern: 'fork',
      ply: 9,
      fen: '',
      best: '',
      played: '',
      wasSeen: true,
    } as const;
    expect(saySeen([])).toBe('No chance');
    expect(saySeen([chance])).toBe('1 chance, 1 seen');
    expect(saySeen([chance, { ...chance, wasSeen: false }])).toBe('2 chances, 1 seen');
  });

  it('names a game by its opponent, and a simulated one by its length', () => {
    expect(sayGame(playedGame())).toBe('RookieRon, lost');
    expect(sayGame(playedGame({ from: 'ours', opponent: 'Computer' }))).toBe('2 moves, lost');
  });
});

describe('the words beside the board', () => {
  it('say where the game is and what was played last', () => {
    const course = offered(false);
    expect(sayPlace(course)).toBe('Italian Game, move 6');
    expect(sayLastMove(course.moves, course.start)).toBe('I played h6.');
    expect(sayLastMove([], START)).toBe('The first 3 moves are made. You have White.');
  });

  it('name the pattern', () => {
    expect(sayPattern('fork')).toBe('Fork.');
    expect(sayPattern('discovered-attack')).toBe('Discovered attack.');
  });
});

describe('the end', () => {
  it('has four endings', () => {
    expect(sayEnding(seen(false))).toBe('You proved me wrong.');
    expect(sayEnding(overlooked(false))).toBe('I was right this time.');
    expect(sayEnding(seen(true))).toBe('I knew that you would see it.');
    expect(sayEnding(overlooked(true))).toBe('I was wrong.');
  });

  it('counts the notes', () => {
    expect(sayScore({ right: 2, wrong: 1 })).toBe('My notes so far: right 2 times, wrong 1 time.');
  });

  it('says since when the opponent has had the square in mind', () => {
    expect(sayIdea(explain(seen()))).toMatch(/^I had f7 in mind since move 4\. Your knight on f7/);
  });

  it('does not claim a plan that began with the last move', () => {
    const course = explain(seen());
    const [first, last] = course.thoughts;
    const changed = { ...first, plan: { from: 'c4', to: 'e6', targets: ['e8'] } };
    expect(sayIdea({ ...course, thoughts: [changed, last] })).toMatch(/^Your knight on f7/);
  });
});
