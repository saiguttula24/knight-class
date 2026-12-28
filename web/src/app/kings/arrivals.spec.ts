import { addKing, fallenKing, makeRoom, pickGame, settle, takeIn } from './arrivals';
import { NOTHING, type KeptKing, type Memory } from './memory';
import { keptKing, lostGame, missedMate } from './samples';
import { winBack } from './wobbling';

const lost = (day: number) => lostGame(`lost ${day}`, { playedAt: day });
const drawn = (day: number) => lostGame(`drawn ${day}`, { playedAt: day, result: 'drawn' });
const ready = (id: string) => keptKing(id);
const stands = (king: KeptKing) => winBack(king, 'mate', Date.now());
const idsOf = ({ kings }: Pick<Memory, 'kings'>) => kings.map(({ game }) => game.id);

/** Lets the engine look at everything. It finds something in every game that is not in `empty`. */
function settleAll(memory: Memory, empty: string[] = []): { memory: Memory; order: string[] } {
  const order: string[] = [];
  for (let game = pickGame(memory); game; game = pickGame(memory)) {
    order.push(game.id);
    memory = settle(memory, game, empty.includes(game.id) ? undefined : missedMate);
  }
  return { memory, order };
}

describe('games that arrive', () => {
  it('are kings on the shelf if they were lost, and wait behind it otherwise', () => {
    const memory = takeIn(NOTHING, [lost(3), drawn(2), lost(1)]);
    expect(memory.kings).toMatchObject([
      { game: { id: 'lost 3' }, look: 'waiting', remembered: 0, date: 3 },
      { game: { id: 'lost 1' }, look: 'waiting', remembered: 0, date: 1 },
    ]);
    expect(memory.spares).toEqual([drawn(2)]);
  });

  it('come only once', () => {
    const memory = takeIn(NOTHING, [lost(3), drawn(2)]);
    expect(takeIn(memory, [lost(4), lost(3), drawn(2)])).toEqual({
      ...memory,
      kings: [...memory.kings, fallenKing(lost(4))],
    });
  });

  it('do not come again if the visitor has pasted them before the site had them', () => {
    const pasted = lostGame('pasted:1', { from: 'pasted' });
    const memory = addKing(NOTHING, fallenKing(pasted));
    expect(idsOf(takeIn(memory, [lost(3)]))).toEqual(['pasted:1']);
    const other = lostGame('other', { moves: [...pasted.moves, 'd2d4'] });
    expect(idsOf(takeIn(memory, [other]))).toEqual(['pasted:1', 'other']);
  });

  it('are looked at from the newest to the oldest, and first the ones that were lost', () => {
    const memory = takeIn(NOTHING, [drawn(9), lost(1), lost(5), drawn(8)]);
    expect(settleAll(memory).order).toEqual(['lost 5', 'lost 1', 'drawn 9']);
    expect(pickGame(memory, new Set(['lost 5']))?.id).toBe('lost 1');
  });

  it('leave if there is nothing to win back', () => {
    const { memory } = settleAll(takeIn(NOTHING, [lost(3), lost(2), lost(1)]), ['lost 2']);
    expect(idsOf(memory)).toEqual(['lost 3', 'lost 1']);
  });

  it('stay, whatever the engine says, if the king has been won back already', () => {
    const memory = { ...NOTHING, kings: [stands(fallenKing(lost(3)))] };
    const [king] = settle(memory, lost(3)).kings;
    expect(king).toMatchObject({ look: 'ready', ending: 'mate', wobblesAt: undefined });
    expect(settle(memory, lost(3), missedMate).kings[0].wobblesAt).toBeDefined();
  });

  it('do not change a king that another tab has prepared', () => {
    const memory = { ...NOTHING, kings: [stands(ready('lost 3'))] };
    expect(settle(memory, lost(3), missedMate)).toBe(memory);
    expect(settle(memory, lost(3))).toBe(memory);
    expect(settle(NOTHING, lost(3), missedMate)).toBe(NOTHING);
  });

  it('lose the scores of the site as soon as nobody needs them', () => {
    const memory = takeIn(NOTHING, [{ ...lost(3), scores: [{ cp: 12 }] }]);
    expect(memory.kings[0].game.scores).toEqual([{ cp: 12 }]);
    expect(settleAll(memory).memory.kings[0].game).not.toHaveProperty('scores');
  });

  it('are remembered with the reason for the loss', () => {
    const { memory } = settleAll(takeIn(NOTHING, [lost(3)]));
    expect(memory.kings[0]).toMatchObject({ look: 'ready', topic: 'bad-trade' });
  });
});

describe('games that were not lost', () => {
  const others = [drawn(9), drawn(8), drawn(7), drawn(6)];

  it('help out until there are three kings', () => {
    const { memory } = settleAll(takeIn(NOTHING, [...others, lost(5)]), ['drawn 8']);
    expect(idsOf(memory)).toEqual(['lost 5', 'drawn 9', 'drawn 7']);
    expect(memory.spares).toEqual([]);
  });

  it('are not needed if three games were lost, and a king from another game does not count', () => {
    const { memory } = settleAll(takeIn(NOTHING, [...others, lost(3), lost(2), lost(1)]));
    expect(idsOf(memory)).toEqual(['lost 3', 'lost 2', 'lost 1']);
    expect(memory.spares).toEqual([]);
    expect(takeIn(memory, [drawn(10)]).spares).toEqual([]);

    const ours = keptKing('ours', { isGuest: true });
    const first = takeIn({ ...NOTHING, kings: [ours, ready('1'), ready('2')] }, others);
    expect(idsOf(settleAll(first).memory)).toEqual(['ours', '1', '2', 'drawn 9']);
  });
});

describe('a shelf that is full', () => {
  /** 0 is the newest one */
  const kings = Array.from({ length: 70 }, (_, index) => keptKing(`${index}`, { date: -index }));
  const numbers = (list: KeptKing[]) => idsOf({ kings: list }).map(Number);

  it('keeps the newest sixty', () => {
    expect(makeRoom(kings)).toEqual(kings.slice(0, 60));
    expect(makeRoom(kings.slice(0, 60))).toHaveLength(60);
  });

  it('never gives a king away that stands', () => {
    const shelf = kings.map((king, index) => (index < 50 ? king : stands(king)));
    expect(numbers(makeRoom(shelf))).toEqual(numbers([...kings.slice(0, 40), ...kings.slice(50)]));
  });

  it('still has room for the newest ones if nearly all of them stand', () => {
    const shelf = kings.map((king, index) => (index < 15 ? king : stands(king)));
    expect(numbers(makeRoom(shelf))).toEqual(numbers([...kings.slice(0, 10), ...kings.slice(15)]));
  });

  it('takes a single old game that the visitor brings, because it counts from today', () => {
    const memory = { ...NOTHING, kings: kings.slice(0, 60) };
    const king = fallenKing(lost(-900), 1);
    expect(idsOf(addKing(memory, king))).toEqual([
      ...idsOf({ kings: kings.slice(0, 59) }),
      'lost -900',
    ]);
  });
});
