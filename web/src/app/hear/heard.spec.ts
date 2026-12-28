import { type Heard, soundBetween } from './heard';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1';
const D5 = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2';
const TAKEN = 'rnbqkbnr/ppp1pppp/8/3P4/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2';
const CHECK = 'rnbqkbnr/ppp1pppp/8/1B1p4/4P3/8/PPPP1PPP/RNBQK1NR b KQkq - 1 2';

describe('the sound of a change on the board', () => {
  const game = {};
  const at = (fen: string, more: Partial<Heard> = {}): Heard => ({
    game,
    fen,
    good: 0,
    isStopped: false,
    ...more,
  });

  it('knows a move, a capture and a check', () => {
    expect(soundBetween(at(START), at(E4))).toEqual(['move']);
    expect(soundBetween(at(D5), at(TAKEN))).toEqual(['capture']);
    expect(soundBetween(at(D5), at(CHECK))).toEqual(['check']);
  });

  it('climbs one step with every good move', () => {
    expect(soundBetween(at(E4), at(E4, { good: 1 }))).toEqual(['step', 1]);
    expect(soundBetween(at(E4, { good: 1 }), at(E4, { good: 1 }))).toBeUndefined();
  });

  it('stops a bad move once, and takes it back in silence', () => {
    const stopped = at(START, { isStopped: true });
    expect(soundBetween(at(E4), stopped)).toEqual(['stop']);
    expect(soundBetween(stopped, at(START))).toBeUndefined();
    expect(soundBetween(stopped, at(E4))).toEqual(['move']);
  });

  it('is silent when another game comes to the board', () => {
    expect(soundBetween(undefined, at(E4))).toBeUndefined();
    expect(soundBetween(at(START), { ...at(E4), game: {} })).toBeUndefined();
  });
});
