import { TestBed } from '@angular/core/testing';
import { Address } from '../address';
import packed from '../kings/first-king.json';
import type { ShelfKing } from '../kings/king';
import { toLink } from '../kings/link';
import { firstKing } from '../kings/ours';
import { dayOf } from './next';
import {
  anyMove,
  BAD,
  type FakeEngine,
  type FakeShelf,
  game,
  GOOD,
  king,
  openPage,
  PLY,
} from './samples';
import { Visit } from './visit';

describe('a visit', () => {
  let shelf: FakeShelf;
  let engine: FakeEngine;
  let visit: Visit;

  function open(hash = '', kings: ShelfKing[] = [], sleep = 0): void {
    ({ shelf, engine } = openPage(hash, kings));
    engine.sleep = sleep;
    visit = TestBed.inject(Visit);
    TestBed.tick();
  }
  const wait = async (time = 0) => {
    await vi.advanceTimersByTimeAsync(time);
    TestBed.tick();
  };
  async function play(...moves: string[]): Promise<void> {
    for (const uci of moves) {
      visit.play(uci);
      await wait();
    }
  }
  async function winBack(): Promise<void> {
    const good = () => {
      const { good, fen } = visit.attempt()!.state();
      return good === 0 ? GOOD : anyMove(fen);
    };
    while (visit.screen() === 'rescue') await play(good());
  }
  const onTheBoard = () => visit.attempt()?.task.game.id;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', async () => new Response('', { status: 404 }));
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    history.replaceState(null, '', '/');
  });

  describe('for the first time', () => {
    const first = firstKing();
    const [solution] = first.point.best.line;

    it('begins with a king that needs one move, and shows how that game was lost', async () => {
      open();
      expect(visit.screen()).toBe('first');
      const [lost, answer] = first.game.moves.slice(first.point.ply - 1);
      await play(lost);
      expect(visit.attempt()!.board().lastMove).toBe(answer);
      await wait(2500);
      expect(visit.attempt()!.board()).toMatchObject({ guide: solution, movable: first.game.side });
      expect(engine.looked).toEqual([]);
    });

    it('draws the way after any other wrong move, and costs nothing', async () => {
      open();
      await play('g1f1');
      expect(visit.screen()).toBe('first');
      expect(visit.attempt()!.board()).toMatchObject({ guide: solution, movable: first.game.side });
    });

    it('is won by a fast hand, while the answer to the wrong move is still on the board', async () => {
      open();
      visit.play(first.game.moves[first.point.ply - 1]);
      await play(solution);
      expect([visit.screen(), visit.isNewcomer()]).toEqual(['finale', true]);
      expect(visit.attempt()!.state().phase).toBe('won-back');
    });

    it('draws an arrow for somebody who does not know what to do', async () => {
      open();
      expect(visit.attempt()!.board().arrows).toEqual([]);
      await wait(5000);
      expect(visit.attempt()!.board().arrows).toEqual([
        { from: solution.slice(0, 2), to: solution.slice(2, 4), kind: 'better' },
      ]);
    });

    it('ends with a king on the shelf, and only then asks for more', async () => {
      open();
      await play(solution);
      expect(visit.screen()).toBe('finale');
      expect(visit.isNewcomer()).toBe(true);
      expect(shelf.shelf().map(({ standing }) => standing)).toEqual(['up']);
      visit.goHome();
      TestBed.tick();
      expect(visit.screen()).toBe('home');
    });

    it('asks for more only once', async () => {
      open(`#try/${toLink(game('anna'), PLY)}`, [
        king('first', { standing: 'up', wonBackAt: 1, isGuest: true }),
      ]);
      await wait();
      await winBack();
      expect([visit.screen(), visit.isNewcomer()]).toEqual(['finale', false]);
    });
  });

  describe('with kings on the shelf', () => {
    it('opens the rescue with the first move, and the back button leads to the shelf', async () => {
      open('', [king('anna'), king('ben')]);
      expect([visit.screen(), onTheBoard()]).toEqual(['home', 'anna']);
      await play(GOOD);
      expect([visit.screen(), location.hash]).toEqual(['rescue', '#king/anna']);
      expect(visit.attempt()!.state().good).toBe(1);
    });

    it('shows the answer to a bad move for a moment, and a hand on the board ends it', async () => {
      open('#king/anna', [king('anna')]);
      const before = visit.attempt()!.board().fen;
      await play(BAD);
      expect(visit.attempt()!.state().phase).toBe('stopped');
      expect(visit.attempt()!.board().fen).not.toBe(before);
      visit.touch();
      expect(visit.attempt()!.board()).toMatchObject({ fen: before, movable: 'white' });
    });

    it('gives the board back by itself after a bad move', async () => {
      open('#king/anna', [king('anna')]);
      const before = visit.attempt()!.board().fen;
      await play(BAD);
      await wait(3000);
      expect(visit.attempt()!.board()).toMatchObject({ fen: before, movable: 'white' });
    });

    it('begins again from the same position if the visitor wants to', async () => {
      open('#king/anna', [king('anna')]);
      const before = visit.attempt()!.state().fen;
      await play(GOOD);
      expect(visit.attempt()!.state().fen).not.toBe(before);
      visit.restart();
      expect(visit.attempt()!.state()).toMatchObject({ fen: before, good: 0, phase: 'your-move' });
    });

    it('goes from one king to the next with one tap', async () => {
      open('#king/anna', [king('anna'), king('ben')]);
      await winBack();
      expect(visit.screen()).toBe('finale');
      expect(visit.isNewcomer()).toBe(false);
      visit.next();
      TestBed.tick();
      expect([visit.screen(), location.hash, onTheBoard()]).toEqual(['rescue', '#king/ben', 'ben']);
    });

    it('waits with an empty shelf while the games of a player are on their way', () => {
      open();
      shelf.search.set({ state: 'loading', player: { site: 'lichess', name: 'anna' } });
      TestBed.tick();
      expect([visit.screen(), onTheBoard()]).toEqual(['home', undefined]);
    });

    it('keeps the king on the board while others get ready', () => {
      open('', [king('ben', { isNew: true })]);
      shelf.shelf.update((kings) => [king('anna'), ...kings]);
      TestBed.tick();
      expect(onTheBoard()).toBe('ben');
    });

    it('lets the engine look at a king first that nobody has looked at', () => {
      open('', [king('anna', { look: 'waiting', point: undefined })]);
      expect(visit.screen()).toBe('home');
      expect(visit.attempt()).toBeUndefined();
      expect(shelf.prepared).toEqual(['anna']);
    });
  });

  describe('with a king that wobbles', () => {
    const wobbling = king('anna', { standing: 'wobbling', wonBackAt: 1 });

    it('wants to see one move, and the next king follows by itself', async () => {
      open('', [wobbling, king('ben')]);
      expect(visit.attempt()!.task.kind).toBe('recall');
      await play(GOOD);
      expect(shelf.recalled).toEqual([['anna', true]]);
      expect([visit.screen(), onTheBoard()]).toEqual(['home', 'anna']);
      await wait(2500);
      expect([visit.screen(), onTheBoard()]).toEqual(['home', 'ben']);
    });

    it('stands again after a wrong move too, but comes back sooner', async () => {
      open('', [wobbling]);
      await play(BAD, GOOD);
      expect(shelf.recalled).toEqual([['anna', false]]);
    });
  });

  describe('with a link', () => {
    const code = toLink(game('anna'), PLY);

    it('lets a stranger play before the engine is awake', async () => {
      open(`#try/${code}`, [], 4000);
      expect(visit.attempt()).toBeUndefined();
      visit.play(GOOD);
      expect(visit.early()).toBe(GOOD);
      await wait(4500);
      expect(visit.attempt()!.task.kind).toBe('friend');
      expect(visit.attempt()!.state().good).toBe(1);
    });

    it('says what is wrong with a broken one', () => {
      open('#try/broken');
      expect(visit.problem()).toMatch(/^This link is not complete/);
    });

    it('says that nobody knows a famous king', async () => {
      vi.stubGlobal('fetch', async () => Response.json([]));
      open('#famous/nobody', [king('anna')]);
      await wait();
      expect(visit.problem()).toBe('Nobody knows this king any more.');
    });

    it('tries once more when the connection is back and somebody comes again', async () => {
      const day = dayOf(Date.now());
      open(`#day/${day}`, [king('anna')]);
      await wait();
      expect(visit.problem()).toMatch(/could not be loaded/);
      vi.stubGlobal('fetch', async () => Response.json([packed]));
      visit.goHome();
      await wait();
      TestBed.inject(Address).go({ page: 'day', day });
      await wait();
      expect([visit.problem(), visit.attempt()?.task.kind]).toEqual([undefined, 'day']);
    });

    it('explains that a king lives in another browser', () => {
      open('#king/lichess:other', [king('anna')]);
      expect(visit.problem()).toMatch(/^This king is not here/);
    });

    it('opens every page that has an address', () => {
      open('', [king('anna')]);
      const address = TestBed.inject(Address);
      for (const [page, screen] of [
        ['join', 'join'],
        ['match', 'match'],
        ['about', 'about'],
      ] as const) {
        address.go({ page });
        expect(visit.screen()).toBe(screen);
      }
      address.go({ page: 'game', id: 'opera-1858' });
      expect(visit.screen()).toBe('lesson');
    });
  });
});
