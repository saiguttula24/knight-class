import { TestBed } from '@angular/core/testing';
import { Scene } from './scene';
import type { ShelfKing } from './kings/king';
import { LessonStore } from './lesson/store';
import { Playing } from './match/playing';
import { anyMove, GOOD, king, openPage } from './visit/samples';
import { Visit } from './visit/visit';

describe('what stands above the board', () => {
  function open(hash = '', kings: ShelfKing[] = []) {
    const page = openPage(hash, kings);
    const [visit, scene] = [TestBed.inject(Visit), TestBed.inject(Scene)];
    TestBed.tick();
    return { ...page, visit, scene };
  }
  const settle = async () => {
    await vi.advanceTimersByTimeAsync(0);
    TestBed.tick();
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', async () => new Response('', { status: 404 }));
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    sessionStorage.clear();
    history.replaceState(null, '', '/');
  });

  it('asks where it went wrong as long as the engine is looking', () => {
    const { scene } = open('', [king('anna', { look: 'waiting', point: undefined })]);
    expect(scene.words()).toEqual({ title: 'Where did it go wrong?', line: 'Against anna' });
  });

  it('is happy when no king has fallen, but only after it has looked for a new one', async () => {
    const saved = { standing: 'up', wonBackAt: 1 } as const;
    const { scene } = open('', [king('anna', saved), king('ben', saved)]);
    expect([scene.words().title, scene.board().movable]).toEqual(['One moment.', null]);
    await settle();
    expect(scene.words().title).toBe('All your kings stand.');
    expect(scene.board().movable).toBe('white');
  });

  it('says that it is looking for games, and lets nobody move in the meantime', () => {
    const { scene, shelf } = open();
    shelf.search.set({ state: 'loading', player: { site: 'lichess', name: 'me' } });
    TestBed.tick();
    expect(scene.words()).toEqual({
      title: 'One moment.',
      line: 'Looking for new games of me on Lichess.',
    });
    expect(scene.board().movable).toBeNull();
  });

  it('lets the other king fall when a rescue is won, and says who gives up', async () => {
    const { scene, visit } = open('#king/anna', [king('anna')]);
    while (visit.screen() === 'rescue') {
      const { good, fen } = visit.attempt()!.state();
      visit.play(good === 0 ? GOOD : anyMove(fen));
      await settle();
    }
    expect(scene.words()).toEqual({ title: 'anna gives up.', line: 'Without one wrong move.' });
    expect(scene.duel()).toMatchObject({
      words: ['You won', 'it back.'],
      mine: 'up',
      theirs: 'down',
    });
  });

  it('goes on with a game that was interrupted, and celebrates when it is won', async () => {
    const moves = ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6'];
    const unfinished = JSON.stringify({ level: 'easy', side: 'white', moves });
    sessionStorage.setItem('unfinished-match', unfinished);
    const { scene } = open('#play');
    expect([scene.words().title, scene.duel()]).toEqual(['Play a game here.', undefined]);
    void TestBed.inject(Playing).play('h5f7');
    await settle();
    expect(scene.words().title).toBe('Checkmate.');
    expect(scene.duel()).toMatchObject({ words: ['You', 'won.'], mine: 'up', theirs: 'down' });
    expect(sessionStorage.length).toBe(0);
  });

  it('has no king for a broken link', () => {
    expect(open('#try/broken').scene.words().title).toBe('No king here');
  });

  it('has no game that is not on the shelf', async () => {
    const { scene } = open('#game/nothing');
    TestBed.inject(LessonStore);
    await settle();
    expect(scene.words().title).toBe('No game here');
  });
});
