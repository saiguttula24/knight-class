import type { MatchState } from '../rescue/match';
import { matchHeadline, sayMatch } from './words';

const state = (more: Partial<MatchState>): MatchState => ({
  phase: 'your-move',
  fen: '',
  moves: ['e2e4', 'e7e5'],
  ...more,
});

describe('what the page says during a game', () => {
  it('says whose turn it is', () => {
    expect(sayMatch(state({ moves: [] }), 'white')).toBe('Make a move, and the game begins.');
    expect(sayMatch(state({ moves: ['e2e4'] }), 'black')).toBe('White has begun. Your move.');
    expect(sayMatch(state({}), 'white')).toBe('Your move.');
    expect(sayMatch(state({ phase: 'answering' }), 'white')).toBe('Black thinks.');
  });

  it('leads from a lost game to the rescue, as soon as the engine has found the moment', () => {
    const lost = state({ phase: 'over', result: 'lost', ending: 'mate' });
    expect(sayMatch(lost, 'white', { state: 'looking' })).toMatch(/Looking for the moment/);
    expect(sayMatch(lost, 'white', { state: 'ready', id: 'here:1' })).toBe(
      'Your king fell. Now win the game back.',
    );
    expect(sayMatch(lost, 'white', { state: 'nothing' })).toMatch(
      /no good moment to win this game back/,
    );
  });

  it('says above the board how the game has ended', () => {
    const titleOf = (more: Partial<MatchState>) =>
      matchHeadline(state({ phase: 'over', ...more })).title;
    expect(matchHeadline(state({})).title).toBe('Play a game here.');
    expect(titleOf({ result: 'won', ending: 'mate' })).toBe('Checkmate.');
    expect(titleOf({ result: 'won', ending: 'resigned' })).toBe('The computer gives up.');
    expect(titleOf({ result: 'lost', ending: 'resigned' })).toBe('You gave up.');
    expect(titleOf({ result: 'drawn', ending: 'draw' })).toBe('A draw.');
  });

  it('puts trouble with the engine first', () => {
    expect(sayMatch(state({ problem: 'The chess engine stopped working.' }), 'white')).toBe(
      'The chess engine stopped working.',
    );
  });
});
