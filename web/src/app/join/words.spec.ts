import type { Player } from '../games/players';
import { GamesProblem, type Reason } from '../games/problem';
import { sayNames, sayPlayer, sayProblem, saySearch } from './words';

const NOW = new Date(2026, 11, 28, 9, 0).getTime();
const anna: Player = { site: 'lichess', name: 'anna', rating: 1420, lastSeen: NOW - 1000 };

describe('two players with the same name', () => {
  it('can be told apart', () => {
    expect(sayPlayer(anna, NOW)).toBe('anna on Lichess, 1420, last seen today');
    expect(sayPlayer({ site: 'chess.com', name: 'Anna' }, NOW)).toBe('Anna on Chess.com');
    expect(sayNames([anna, { site: 'chess.com', name: 'Anna2010' }])).toBe(
      'anna on Lichess and Anna2010 on Chess.com',
    );
  });
});

describe('when no games come', () => {
  const problem = (reason: Reason, message = '') => new GamesProblem(reason, message, 'chess.com');

  it('says what to do next', () => {
    expect(sayProblem(problem('not-found'), 'anna')).toBe(
      'Nobody on Chess.com is called “anna”. Check the spelling.',
    );
    expect(sayProblem(problem('busy'), 'anna')).toBe(
      'Chess.com asks us to wait a minute. Try again then.',
    );
    expect(sayProblem(problem('offline'), 'anna')).toBe(
      'No answer from Chess.com. Check your connection and try again.',
    );
    expect(sayProblem(new GamesProblem('not-found', ''), 'anna')).toBe(
      'Nobody on Chess.com or Lichess is called “anna”. Check the spelling.',
    );
    expect(sayProblem(problem('not-supported'), 'https://chess.com/game/1')).toMatch(
      /paste the moves of the game\.$/,
    );
  });

  it('knows a link from a name', () => {
    const nobody = new GamesProblem('not-found', '', 'lichess');
    expect(sayProblem(nobody, 'https://lichess.org/@/anna')).toBe(
      'Nobody on Lichess is called “anna”. Check the spelling.',
    );
    expect(sayProblem(nobody, 'https://lichess.org/abcdefgh')).toBe(
      'There is no such game on Lichess. Check the link.',
    );
  });

  it('repeats what is wrong with a pasted game, and never a whole one', () => {
    expect(
      sayProblem(
        problem('unreadable', 'Move 14 for White, Nf9, is not possible in this position.'),
        '1. e4',
      ),
    ).toBe('Move 14 for White, Nf9, is not possible in this position.');
    expect(sayProblem(problem('not-found'), 'x'.repeat(500)).length).toBeLessThan(120);
  });
});

describe('the quiet line under the shelf', () => {
  it('tells whose games are on their way, and nothing if nobody is asked', () => {
    expect(saySearch({ state: 'loading', player: anna })).toBe(
      'Looking for new games of anna on Lichess.',
    );
    expect(saySearch({ state: 'idle' })).toBe('');
  });
});
