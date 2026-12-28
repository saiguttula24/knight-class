import type { ShelfKing } from '../kings/king';
import type { TurningPoint } from '../rescue/turning-point';
import { dayOf, offerNext, stayOrChange } from './next';
import type { Task } from './task';

const point: TurningPoint = {
  ply: 1,
  kind: 'winning',
  chanceBefore: 90,
  chanceAfter: 9,
  best: { score: { cp: 0 }, line: [], depth: 0 },
};
const king = (id: string, more: Partial<ShelfKing> = {}): ShelfKing => ({
  game: {
    id,
    from: 'lichess',
    side: 'white',
    opponent: 'anna',
    moves: ['e2e4'],
    result: 'lost',
    ending: 'mate',
  },
  look: 'ready',
  point,
  remembered: 0,
  standing: 'down',
  isNew: false,
  ...more,
});

describe('what comes next', () => {
  const task = (id: string, kind: Task['kind']): Task => ({ kind, game: king(id).game, point });
  const [day, famous] = [
    task('ours:day', 'day'),
    [task('ours:opera', 'famous'), task('ours:vienna', 'famous')],
  ];
  const won = (id: string) => king(id, { standing: 'up', wonBackAt: 1 });

  it('is a king of the visitor, as long as there is one', () => {
    const own = king('a');
    expect(offerNext([own], day, famous)).toEqual({ kind: 'king', king: own });
  });

  it('is a king that the engine has not looked at yet, if nothing else is ready', () => {
    const waiting = king('a', { look: 'waiting' });
    expect(offerNext([waiting], day)).toEqual({ kind: 'king', king: waiting });
  });

  it('is the king of the day after all own ones, then a famous one, then a game here', () => {
    expect(offerNext([won('a')], day, famous)).toEqual({ kind: 'day', task: day });
    expect(offerNext([won('a'), won('ours:day')], day, famous)).toEqual({
      kind: 'famous',
      task: famous[0],
    });
    expect(offerNext([won('ours:day'), won('ours:opera')], day, famous)).toEqual({
      kind: 'famous',
      task: famous[1],
    });
    expect(
      offerNext([won('ours:day'), won('ours:opera'), won('ours:vienna')], day, famous),
    ).toEqual({ kind: 'match' });
  });

  it('is another king if this one was too hard', () => {
    const [hard, other] = [king('hard'), king('other')];
    expect(offerNext([hard, other], day, famous, 'hard')).toEqual({ kind: 'king', king: other });
    expect(offerNext([hard], day, famous, 'hard')).toEqual({ kind: 'day', task: day });
    expect(offerNext([], day, famous, 'ours:day')).toEqual({ kind: 'famous', task: famous[0] });
  });

  it('is a game here if our kings could not be loaded', () => {
    expect(offerNext([won('a')])).toEqual({ kind: 'match' });
  });
});

describe('the king on the board of the first page', () => {
  it('stays when others get ready', () => {
    const [current, better] = [king('a'), king('b')];
    expect(stayOrChange(current, better, [better, current], false)).toBe(current);
  });

  it('makes room for a game that was lost since the last visit', () => {
    const [current, arrival] = [king('a'), king('b', { isNew: true, look: 'waiting' })];
    expect(stayOrChange(current, current, [arrival, current], false)).toBe(arrival);
  });

  it('stays if the visitor has touched something, wobbles, or has just arrived itself', () => {
    const arrival = king('b', { isNew: true });
    const current = king('a');
    expect(stayOrChange(current, current, [arrival, current], true)).toBe(current);
    for (const special of [king('a', { standing: 'wobbling' }), king('a', { isNew: true })]) {
      expect(stayOrChange(special, special, [arrival, special], false)).toBe(special);
    }
  });

  it('goes on to the next one as soon as it stands or is gone', () => {
    const [current, next] = [king('a'), king('b')];
    expect(stayOrChange(current, next, [king('a', { standing: 'up' }), next], true)).toBe(next);
    expect(stayOrChange(current, next, [next], true)).toBe(next);
  });
});

describe('the day', () => {
  it('is the one in the calendar of the visitor', () => {
    expect(dayOf(new Date(2026, 11, 28, 0, 5).getTime())).toBe('2026-12-28');
    expect(dayOf(new Date(2027, 0, 3, 23, 59).getTime())).toBe('2027-01-03');
  });
});
