import type { PlayedGame } from '../games/game';
import type { RescueState } from '../rescue/rescue';
import type { TurningPoint } from '../rescue/turning-point';
import type { Task } from './task';
import {
  headline,
  sayDay,
  sayHelp,
  sayKing,
  sayOutcome,
  sayRemember,
  sayState,
  sayWho,
  sayWhose,
} from './words';

const NOW = new Date(2026, 11, 28, 9, 0).getTime();
const HOUR = 60 * 60 * 1000;
const game: PlayedGame = {
  id: 'lichess:a',
  from: 'lichess',
  side: 'white',
  opponent: 'knight_rider',
  moves: ['e2e4'],
  result: 'lost',
  ending: 'mate',
  playedAt: NOW - 12 * HOUR,
};
const point: TurningPoint = {
  ply: 45,
  kind: 'winning',
  chanceBefore: 90,
  chanceAfter: 20,
  best: { score: { cp: 500 }, line: ['e2e4'], depth: 16 },
};
const task: Task = { kind: 'own', game, point };

describe('when a game was played', () => {
  it('counts the nights in between and not the hours', () => {
    expect(sayDay(NOW - 8 * HOUR, NOW)).toBe('today');
    expect(sayDay(NOW - 10 * HOUR, NOW)).toBe('yesterday');
    expect(sayDay(NOW - 3 * 24 * HOUR, NOW)).toBe('on Friday');
    expect(sayDay(NOW - 8 * 24 * HOUR, NOW)).toBe('last week');
    expect(sayDay(NOW - 21 * 24 * HOUR, NOW)).toBe('3 weeks ago');
    expect(sayDay(NOW - 100 * 24 * HOUR, NOW)).toBe('3 months ago');
  });

  it('is part of the name of a game', () => {
    expect(sayWho({ game }, NOW)).toBe('Against knight_rider, yesterday');
    expect(sayWho({ game: { ...game, playedAt: undefined } }, NOW)).toBe('Against knight_rider');
    expect(sayWho({ game: { ...game, opponent: '' } }, NOW)).toBe('Your game from yesterday');
    expect(sayWho({ game: { ...game, opponent: '', playedAt: NOW - 3 * 24 * HOUR } }, NOW)).toBe(
      'Your game from Friday',
    );
    expect(sayWho({ game: { ...game, opponent: '', playedAt: undefined } }, NOW)).toBe('Your game');
    expect(sayWho({ game: { ...game, from: 'here', opponent: 'Computer' } }, NOW)).toBe(
      'Against the computer, yesterday',
    );
    expect(sayWho({ game: { ...game, opponent: '' }, isGuest: true }, NOW)).toBe(
      "Somebody else's game",
    );
  });
});

describe('the line above the board', () => {
  it('says what was lost in a game of the visitor', () => {
    expect(headline(task, NOW)).toEqual({
      title: 'You were winning here.',
      line: 'Against knight_rider, yesterday',
    });
    expect(headline({ ...task, point: { ...point, kind: 'open' } }, NOW).title).toBe(
      'You could still save this.',
    );
  });

  it('tells a stranger which side is theirs', () => {
    expect(headline({ ...task, kind: 'friend' }, NOW).line).toBe('From a friend. You play White.');
    expect(headline({ ...task, kind: 'day' }, NOW).line).toBe(
      'The king of the day. You play White.',
    );
  });

  it('never calls the king of somebody else a game of the visitor', () => {
    const whose = (kind: Task['kind']) => sayWhose({ ...task, kind }, NOW);
    expect(whose('own')).toBe('Against knight_rider, yesterday');
    expect(whose('recall')).toBe('Against knight_rider, yesterday');
    expect(whose('day')).toBe('The king of the day. You play White.');
  });

  it('says who played a famous game', () => {
    const ours = { id: 'kramnik', game, point, who: 'Deep Fritz against Kramnik, 2006' };
    expect(headline({ ...task, kind: 'famous', ours }, NOW).line).toBe(
      'Deep Fritz against Kramnik, 2006',
    );
  });
});

describe('the end of a rescue', () => {
  it('praises, and looks forward to the next king of the day', () => {
    expect(sayOutcome('own', true)).toBe('Without one wrong move.');
    expect(sayOutcome('own', false)).toBe('');
    expect(sayOutcome('first', true)).toBe('');
    expect(sayOutcome('day', false)).toBe('New king tomorrow.');
    expect(sayOutcome('day', true)).toBe('No wrong move. New king tomorrow.');
  });
});

describe('what to remember', () => {
  it('is about the end of the game if no move was a mistake', () => {
    const words = {
      ply: 45,
      title: '',
      hint: '',
      problem: '',
      better: '',
      remember: 'Count first.',
      tried: [],
      by: 'engine' as const,
    };
    expect(sayRemember({ ...point, words })).toBe('Count first.');
    expect(sayRemember({ ...point, kind: 'time' })).toMatch(/Keep some time/);
    expect(sayRemember({ ...point, kind: 'open' })).toMatch(/^Nothing was lost yet/);
  });
});

describe('a king on the shelf', () => {
  it('has a name for those who do not see it', () => {
    const king = { game, point, look: 'ready' as const, remembered: 0, isNew: false };
    expect(sayKing({ ...king, standing: 'down' }, NOW)).toBe(
      'Against knight_rider, yesterday. Fallen, winning until move 23.',
    );
    expect(sayKing({ ...king, standing: 'wobbling' }, NOW)).toBe(
      'Against knight_rider, yesterday. Wobbles.',
    );
  });
});

describe('what the page says during a rescue', () => {
  const state = (more: Partial<RescueState>): RescueState => ({
    phase: 'your-move',
    fen: '',
    good: 0,
    goal: 3,
    chance: 80,
    ...more,
  });

  it('names the move of the game at the start', () => {
    expect(sayState(state({}), task, 'Qxb2')).toBe('You played Qxb2 here. Find a better move.');
    expect(sayState(state({}), { ...task, kind: 'day' }, 'Qxb2')).toBe(
      'White played Qxb2 here. Find a better move.',
    );
    expect(sayState(state({}), task)).toBe('You play White. Your move.');
  });

  it('does not give the move away when a king wobbles', () => {
    expect(sayState(state({}), { ...task, kind: 'recall' }, 'Qxb2')).toBe('You play White.');
  });

  it('praises, and says how it ends before the last step', () => {
    expect(sayState(state({ phase: 'answering', praise: 'best' }), task)).toBe(
      'The best move. Black thinks.',
    );
    expect(sayState(state({ praise: 'good', good: 1 }), task)).toBe('Good move. Go on.');
    expect(sayState(state({ praise: 'good', good: 2 }), task)).toBe(
      'Good move. Go on until Black gives up.',
    );
    const open: Task = { ...task, point: { ...point, kind: 'open', chanceBefore: 45 } };
    expect(sayState(state({ praise: 'good', good: 5, goal: 6 }), open)).toBe(
      'Good move. One more.',
    );
  });

  it('puts help and trouble first', () => {
    const help = { level: 2 as const, text: 'Look at your queen on c2.', square: 'c2' };
    expect(sayState(state({ help, praise: 'best' }), task)).toBe('Look at your queen on c2.');
    expect(sayState(state({ help, problem: 'The chess engine stopped working.' }), task)).toBe(
      'The chess engine stopped working.',
    );
  });

  it('offers a little more help every time, and nothing after the move', () => {
    const help = (level: 1 | 2 | 3) => ({ help: { level, text: '' } });
    expect([state({}), state(help(1)), state(help(2)), state(help(3))].map(sayHelp)).toEqual([
      'Help me',
      'Which piece?',
      'Which move?',
      undefined,
    ]);
  });
});
