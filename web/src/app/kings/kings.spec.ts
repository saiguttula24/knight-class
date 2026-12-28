import { createEnvironmentInjector, EnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Chess } from 'chess.js';
import { readGame } from '../../../../api/src/chess';
import type { Evaluation } from '../../../../api/src/contract';
import { Engine, EngineError } from '../engine/engine';
import { SharedEngine } from '../engine/shared-engine';
import {
  BLACK_MATES,
  chessComStats,
  chessComUser,
  lichessGame,
  lichessPlayer,
  lichessUser,
  perLine,
  sites,
  WHITE_MATES,
} from '../games/samples';
import { Kings } from './kings';
import { firstKing } from './ours';

const LICHESS = 'https://lichess.org/api/user/mira_lund';
const GAMES = 'https://lichess.org/api/games/user/Mira_Lund';
const CHESS_COM = 'https://api.chess.com/pub/player/mira_lund';
const MIRA = { site: 'lichess', name: 'Mira_Lund' } as const;

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** In the calendar of the visitor, whatever the time zone of this computer is */
const EVENING = new Date(2026, 11, 27, 20).getTime();

// ---------------------------------------------------------------- made-up games, and what the engine finds in them

const white = lichessPlayer('Mira_Lund', 1397);
const black = lichessPlayer('RookieRon', 1420);
type Changes = Record<string, unknown>;

/** Black, Mira, had a level game until 5… Bxd1. */
const level = (id: string, daysAgo: number, changes: Changes = {}) =>
  lichessGame({ id, lastMoveAt: EVENING - daysAgo * DAY, ...changes });
/** White, Mira, was winning until 8. axb4. */
const winning = (id: string, daysAgo: number, changes: Changes = {}) =>
  level(id, daysAgo, {
    moves: BLACK_MATES,
    winner: 'black',
    players: { white, black },
    ...changes,
  });
const CALM = 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7';
/** Nobody made a mistake, and Black, Mira, gave up all the same. */
const calm = (id: string, daysAgo: number, changes: Changes = {}) =>
  level(id, daysAgo, { moves: CALM, status: 'resign', ...changes });
const drawn = { moves: BLACK_MATES.replace(' Nd3#', ''), winner: undefined, status: 'draw' };

const known = new Map<string, Evaluation>();
/** What is best before a move, and that the game is lost from this move on. `answer` punishes it. */
const learn = (game: string, ply: number, best: [cp: number, uci: string], answer: string[]) => {
  const { moves } = readGame(game);
  const mate = moves[ply - 1].color === 'white' ? -1 : 1;
  known.set(moves[ply - 1].before, { score: { cp: best[0] }, line: [best[1]], depth: 16 });
  moves.slice(ply - 1, -1).forEach(({ after }, index) => {
    known.set(after, { score: { mate }, line: answer.slice(index), depth: 16 });
  });
};
learn(WHITE_MATES, 10, [0, 'd6e5'], ['c4f7', 'e8e7', 'c3d5']);
learn(BLACK_MATES, 15, [500, 'f3e5'], ['e5d3']);

/** Everything else is level, and any move is as good as another. */
function evaluate(fen: string): Evaluation {
  const [move] = known.has(fen) ? [] : new Chess(fen).moves({ verbose: true });
  if (move) known.set(fen, { score: { cp: 0 }, line: [move.lan], depth: 10 });
  const mate = fen.split(' ')[1] === 'b' ? 1 : -1;
  return known.get(fen) ?? { score: { mate }, line: [], depth: 0 };
}

// ---------------------------------------------------------------- pages, sites and the engine

let pages: Kings[] = [];

/** Another tab, or the next visit */
function openPage(): Kings {
  const parent = TestBed.inject(EnvironmentInjector);
  const page = createEnvironmentInjector([Kings, SharedEngine], parent).get(Kings);
  pages.push(page);
  return page;
}

const answerWith = (answers: Record<string, unknown>) =>
  vi.spyOn(globalThis, 'fetch').mockImplementation(sites({ [LICHESS]: lichessUser(), ...answers }));
const haveGames = (...games: object[]) => answerWith({ [GAMES]: perLine(...games) });
const asked = () => vi.mocked(fetch).mock.calls.map(([address]) => new URL(String(address)));

const names = (kings: Kings) => kings.shelf().map(({ game }) => game.id.split(':')[1]);
const looks = (kings: Kings) => kings.shelf().map(({ look }) => look);
const isDone = (kings: Kings) =>
  vi.waitFor(() => expect(looks(kings).filter((look) => look !== 'ready')).toEqual([]));

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(EVENING);
  vi.spyOn(Engine.prototype, 'compare').mockImplementation(async (fen, { signal }) => {
    signal?.throwIfAborted();
    return [evaluate(fen)];
  });
});
afterEach(() => {
  pages.forEach((page) => page.forget());
  pages = [];
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('what the visitor types into the field', () => {
  it('can be a name, and the lost games come to the shelf, the newest first', async () => {
    haveGames(winning('game0001', 1), level('game0002', 2), winning('game0003', 3));
    const kings = openPage();
    expect(await kings.enter(' mira_lund ')).toEqual({ kind: 'added', kings: 3 });
    expect(names(kings)).toEqual(['game0001', 'game0002', 'game0003']);
    expect(kings.players()).toMatchObject([MIRA]);
    expect(kings.search()).toEqual({ state: 'idle' });
    await isDone(kings);
    expect(kings.shelf()[0]).toMatchObject({
      standing: 'down',
      point: { ply: 15, kind: 'winning' },
    });
    expect(kings.shelf()[1]).toMatchObject({ point: { ply: 10, kind: 'open' } });
    expect(kings.shelf()[1].point?.words?.title).toBe('This move lets the king be caught');
  });

  it('leads to a question if both sites know the name, and both can be added', async () => {
    const month = `${CHESS_COM}/games/2026/12`;
    answerWith({
      [GAMES]: perLine(level('game0001', 1)),
      [CHESS_COM]: chessComUser(),
      [`${CHESS_COM}/stats`]: chessComStats(),
      [month]: { games: [] },
      [`${CHESS_COM}/games/2026/11`]: { games: [] },
      [`${CHESS_COM}/games/archives`]: { archives: [] },
    });
    const kings = openPage();
    const entered = await kings.enter('mira_lund');
    if (entered.kind !== 'choose') throw new Error(entered.kind);
    expect(entered.players.map(({ site }) => site)).toEqual(['chess.com', 'lichess']);
    expect(kings.players()).toEqual([]);

    await Promise.all(entered.players.map((player) => kings.add(player)));
    expect(kings.players().map(({ site }) => site)).toEqual(['chess.com', 'lichess']);
    expect(names(kings)).toEqual(['game0001']);
  });

  it('can be the name at one of the two sites', async () => {
    answerWith({ [CHESS_COM]: chessComUser(), [GAMES]: perLine(level('game0001', 1)) });
    expect(await openPage().enter('mira_lund', 'lichess')).toEqual({ kind: 'added', kings: 1 });
    const again = await openPage().enter('https://lichess.org/@/mira_lund');
    expect(again).toEqual({ kind: 'added', kings: 0 });
  });

  it('can be a link to a game or a whole game, and the king of that game is ready first', async () => {
    answerWith({ 'https://lichess.org/api/games/export/_ids': perLine(level('game0009', 900)) });
    const kings = openPage();
    const linked = await kings.enter('Look: https://lichess.org/game0009/black');
    expect(linked).toEqual({ kind: 'added', kings: 1, id: 'lichess:game0009' });
    expect(await kings.prepare('lichess:game0009')).toMatchObject({ ply: 10 });

    vi.setSystemTime(EVENING + MINUTE);
    const pasted = await kings.enter(`[White "RookieRon"]\n[Black "anna"]\n\n${BLACK_MATES} 0-1`);
    if (pasted.kind !== 'added') throw new Error(pasted.kind);
    expect(await kings.prepare(pasted.id!)).toMatchObject({ ply: 15 });
    expect(kings.shelf()[0].game).toMatchObject({ id: pasted.id, side: 'white', opponent: 'anna' });
  });

  it('belongs to the visitor if a pasted game has their name, also if they have won it', async () => {
    haveGames();
    const kings = openPage();
    await kings.enter('mira_lund');
    const game = `[White "MIRA_LUND"]\n[Black "anna"]\n\n${WHITE_MATES} 1-0`;
    await kings.enter(game);
    expect(kings.shelf()[0].game).toMatchObject({ side: 'white', result: 'won' });
  });

  it('is on the shelf only once, although it comes as a link and as a text', async () => {
    haveGames(level('game0001', 1));
    const kings = openPage();
    await kings.enter('mira_lund');
    expect(await kings.enter(WHITE_MATES)).toMatchObject({ id: 'lichess:game0001' });
    expect(names(kings)).toEqual(['game0001']);
  });

  it('gets an answer that the page can explain if it leads nowhere', async () => {
    const kings = openPage();
    const reasons = async (text: string, answers = {}) => {
      vi.spyOn(globalThis, 'fetch').mockImplementation(sites(answers));
      const entered = await kings.enter(text);
      const search = kings.search();
      if (entered.kind !== 'problem' || search.state !== 'problem') throw new Error(entered.kind);
      expect(search.problem).toBe(entered.problem);
      return entered.problem.reason;
    };
    expect(await reasons('mira_lund')).toBe('not-found');
    expect(await reasons('mira_lund', { [LICHESS]: 503 })).toBe('offline');
    expect(await reasons('mira_lund', { [LICHESS]: lichessUser(), [GAMES]: 500 })).toBe('offline');
    expect(await reasons('what is this?')).toBe('unreadable');
    expect(await reasons('1. e4 e5 2. Nf9 Nc6')).toBe('unreadable');
    expect(await reasons('https://www.chess.com/game/live/1234')).toBe('not-supported');

    haveGames();
    await kings.enter('mira_lund');
    expect(kings.search()).toEqual({ state: 'idle' });
  });

  it('counts only once if it is corrected before the answer comes', async () => {
    haveGames(level('game0001', 1));
    const kings = openPage();
    const [first, second] = await Promise.all([kings.enter('mira_lun'), kings.enter('mira_lund')]);
    expect([first.kind, second.kind]).toEqual(['stopped', 'added']);
    expect(kings.players()).toHaveLength(1);
    expect(kings.search()).toEqual({ state: 'idle' });
  });
});

describe('the engine', () => {
  it('has the newest king ready while the other games are still on their way', async () => {
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({ start: (one) => void (controller = one) });
    const send = (game: object) => controller.enqueue(new TextEncoder().encode(perLine(game)));
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (address) =>
      String(address).startsWith(GAMES) ? new Response(body) : Response.json(lichessUser()),
    );
    const kings = openPage();
    const entered = kings.enter('mira_lund', 'lichess');
    await vi.waitFor(() =>
      expect(kings.search()).toMatchObject({ state: 'loading', player: MIRA }),
    );

    send(level('game0001', 1, { winner: 'black' }));
    send(level('game0002', 2));
    await vi.waitFor(() => expect(looks(kings)).toEqual(['ready']));
    expect(kings.next()?.game.id).toBe('lichess:game0002');
    send(winning('game0003', 3));
    controller.close();
    expect(await entered).toEqual({ kind: 'added', kings: 2 });
    await isDone(kings);
  });

  it('looks at one game after the other, the newest first, and at the chosen one before all others', async () => {
    const games = [1, 2, 3, 4, 5].map((day) => winning(`game000${day}`, day));
    haveGames(...games);
    const kings = openPage();
    const order = watchOrder(kings);
    await kings.enter('mira_lund');
    expect(await kings.prepare('lichess:game0004')).toMatchObject({ kind: 'winning' });
    await isDone(kings);
    expect(order()).toEqual(['game0001', 'game0004', 'game0002', 'game0003', 'game0005']);
  });

  it('does nothing in the background while a rescue waits for it', async () => {
    haveGames(winning('game0001', 1), winning('game0002', 2));
    const parent = TestBed.inject(EnvironmentInjector);
    const injector = createEnvironmentInjector([Kings, SharedEngine], parent);
    const [kings, engine] = [injector.get(Kings), injector.get(SharedEngine)];
    pages.push(kings);
    let answer = () => {};
    vi.mocked(Engine.prototype.compare).mockImplementationOnce(
      () => new Promise((resolve) => (answer = () => resolve([evaluate(new Chess().fen())]))),
    );
    const rescue = engine.evaluate(new Chess().fen(), { depth: 16 });
    await kings.enter('mira_lund');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(looks(kings)).toEqual(['waiting', 'waiting']);

    answer();
    await rescue;
    await isDone(kings);
  });

  it('starts at the end of a game that was given up too early', async () => {
    haveGames(calm('game0001', 1));
    const kings = openPage();
    await kings.enter('mira_lund');
    const point = await kings.prepare('lichess:game0001');
    expect(point).toMatchObject({ ply: CALM.split(' ').length, kind: 'open' });
  });

  it('takes a game from the shelf if it was not lost and there is nothing to win back', async () => {
    haveGames(level('game0002', 2));
    const kings = openPage();
    await kings.enter('mira_lund');
    const won = await kings.enter(`[Black "Mira_Lund"]\n\n${CALM} 0-1`);
    if (won.kind !== 'added') throw new Error(won.kind);
    expect(await kings.prepare(won.id!)).toBeUndefined();
    await isDone(kings);
    expect(names(kings)).toEqual(['game0002']);
  });

  it('tells whoever waits for a king that it does not work, and tries again at the next visit', async () => {
    haveGames(level('game0001', 1), level('game0002', 2));
    vi.mocked(Engine.prototype.compare).mockRejectedValue(new EngineError('No engine here.'));
    await openPage().enter('mira_lund');
    const [page] = pages;
    await expect(page.prepare('lichess:game0002')).rejects.toThrow('No engine here.');
    expect(looks(page)).toEqual(['waiting', 'waiting']);

    vi.mocked(Engine.prototype.compare).mockImplementation(async (fen) => [evaluate(fen)]);
    const next = openPage();
    await next.refresh();
    await isDone(next);
  });

  it('goes on with the others if one game cannot be read', async () => {
    haveGames(level('game0001', 1), level('game0002', 2));
    vi.mocked(Engine.prototype.compare).mockRejectedValue(new EngineError('No engine here.'));
    await openPage().enter('mira_lund');
    const stored = localStorage.getItem('knight-class')!;
    localStorage.setItem('knight-class', stored.replace('e2e4', 'e2e5'));

    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(Engine.prototype.compare).mockImplementation(async (fen) => [evaluate(fen)]);
    const next = openPage();
    await next.refresh();
    await vi.waitFor(() => expect(looks(next)).toEqual(['waiting', 'ready']));
    expect(errors).toHaveBeenCalledOnce();
    await expect(next.prepare('lichess:game0001')).rejects.toThrow('is not possible');
  });
});

/** The order in which kings became ready */
function watchOrder(kings: Kings): () => string[] {
  const order: string[] = [];
  const look = () => {
    for (const { game, look } of kings.shelf()) {
      const name = game.id.split(':')[1];
      if (look === 'ready' && !order.includes(name)) order.push(name);
    }
    return order;
  };
  const compare = vi.mocked(Engine.prototype.compare).getMockImplementation()!;
  vi.mocked(Engine.prototype.compare).mockImplementation(async function (this: Engine, ...search) {
    look();
    return compare.apply(this, search);
  });
  return look;
}

it('lets drawn and won games help out, but only with a win that was thrown away', async () => {
  haveGames(
    winning('drawn001', 1, drawn),
    winning('won00001', 2, { winner: 'white' }),
    level('drawn002', 3, { ...drawn, moves: WHITE_MATES.replace(' Nd5#', '') }),
    level('lost0001', 4),
    winning('drawn003', 5, drawn),
    winning('drawn004', 6, drawn),
  );
  const kings = openPage();
  expect(await kings.enter('mira_lund')).toEqual({ kind: 'added', kings: 1 });
  expect(names(kings)).toEqual(['lost0001']);
  await vi.waitFor(() => expect(names(kings)).toEqual(['drawn001', 'won00001', 'lost0001']));
  await isDone(kings);
});

describe('the next visit', () => {
  const sinceOf = (address: URL) => Number(address.searchParams.get('since'));

  it('finds the shelf as it was', async () => {
    haveGames(winning('game0001', 1), level('game0002', 2));
    const first = openPage();
    await first.enter('mira_lund');
    await isDone(first);
    first.wonBack('lichess:game0002', 'mate');
    const next = openPage();
    expect(next.players()).toEqual(first.players());
    expect(next.shelf()).toEqual(first.shelf().map((king) => ({ ...king, isNew: false })));
  });

  it('brings only games that are new, and marks them', async () => {
    haveGames(winning('game0002', 2));
    await openPage().enter('mira_lund');
    vi.setSystemTime(EVENING + 11 * MINUTE);
    haveGames(level('game0001', -0.005), winning('game0002', 2));
    const next = openPage();
    await next.refresh();
    expect(next.shelf().map(({ isNew }) => isNew)).toEqual([true, false]);
    expect(names(next)).toEqual(['game0001', 'game0002']);
    // The site compares it with the start of a game, so a day is taken off.
    expect(sinceOf(asked().at(-1)!)).toBe(EVENING - 3 * DAY);
  });

  it('asks a site at most every ten minutes', async () => {
    haveGames(winning('game0001', 1));
    const kings = openPage();
    await kings.enter('mira_lund');
    const count = asked().length;
    vi.setSystemTime(EVENING + 9 * MINUTE);
    await kings.refresh();
    await openPage().refresh();
    expect(asked()).toHaveLength(count);
    vi.setSystemTime(EVENING + 10 * MINUTE);
    await Promise.all([kings.refresh(), kings.refresh()]);
    expect(asked()).toHaveLength(count + 1);
  });

  it('asks for all games once a week, and the engine looks at none of them again', async () => {
    const quiet = { ...drawn, moves: CALM };
    const [nothing, open] = [level('drawn001', 1, quiet), level('game0002', 2)];
    haveGames(nothing, open);
    const kings = openPage();
    await kings.enter('mira_lund');
    const end = readGame(CALM).moves.at(-1)!.after;
    const looks = () =>
      vi.mocked(Engine.prototype.compare).mock.calls.filter(([fen]) => fen === end).length;
    await vi.waitFor(() => expect(looks()).toBe(1));

    vi.setSystemTime(EVENING + 6 * DAY);
    await kings.refresh();
    expect(sinceOf(asked().at(-1)!)).toBeGreaterThan(0);
    vi.setSystemTime(EVENING + 8 * DAY);
    const slow = level('slow0001', 1.5);
    haveGames(nothing, slow, open);
    await kings.refresh();
    expect(sinceOf(asked().at(-1)!)).toBe(0);
    await isDone(kings);
    expect(names(kings)).toEqual(['slow0001', 'game0002']);
    expect(looks()).toBe(1);
  });

  it('is quiet without a connection, and asks again as soon as it is there', async () => {
    haveGames(winning('game0002', 2));
    await openPage().enter('mira_lund');
    vi.setSystemTime(EVENING + DAY);
    const kings = openPage();
    answerWith({ [GAMES]: new TypeError('Failed to fetch') });
    await kings.refresh();
    expect(kings.search()).toEqual({ state: 'idle' });
    expect(names(kings)).toEqual(['game0002']);

    haveGames(level('game0001', 1), winning('game0002', 2));
    await kings.refresh();
    expect(names(kings)).toEqual(['game0001', 'game0002']);
  });

  it('loses nothing if the connection breaks in the middle', async () => {
    const [first, second] = [level('game0001', 1), winning('game0002', 2)];
    const encoder = new TextEncoder();
    let count = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (count++) controller.error(new TypeError('network error'));
        else controller.enqueue(encoder.encode(perLine(first)));
      },
    });
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (address) =>
      String(address).startsWith(GAMES) ? new Response(body) : Response.json(lichessUser()),
    );
    const kings = openPage();
    expect(await kings.enter('mira_lund', 'lichess')).toMatchObject({ kind: 'problem' });
    expect(names(kings)).toEqual(['game0001']);

    haveGames(first, second);
    const next = openPage();
    await next.refresh();
    expect(names(next)).toEqual(['game0001', 'game0002']);
  });
});

describe('a king', () => {
  it('stands after the win, wobbles the next day and wants to see the move again', async () => {
    haveGames(winning('game0001', 1), level('game0002', 2));
    const kings = openPage();
    await kings.enter('mira_lund');
    await isDone(kings);
    const { id } = kings.next()!.game;
    expect(id).toBe('lichess:game0001');
    kings.wonBack(id, 'gave-up');
    expect(kings.shelf()[0]).toMatchObject({ standing: 'up', ending: 'gave-up' });
    expect(kings.next()?.game.id).toBe('lichess:game0002');

    vi.setSystemTime(EVENING + DAY);
    await kings.refresh();
    expect(kings.next()).toMatchObject({ game: { id }, standing: 'wobbling' });
    kings.recall(id, true);
    expect(kings.shelf()[0]).toMatchObject({ standing: 'up', remembered: 1 });
  });

  it('of the first page is the first one on the shelf, as soon as it was won', () => {
    const kings = openPage();
    kings.addOurs(firstKing(), 'mate');
    kings.addOurs(firstKing(), 'mate');
    expect(kings.shelf()).toMatchObject([{ standing: 'up', ending: 'mate', isNew: true }]);
    expect(openPage().shelf()[0].point).toEqual(firstKing().point);
    vi.setSystemTime(EVENING + DAY);
    expect(openPage().next()).toMatchObject({ standing: 'wobbling' });
  });
});

describe('two open tabs', () => {
  const tell = () => window.dispatchEvent(new StorageEvent('storage', { key: 'knight-class' }));

  it('keep what the other one has done', async () => {
    haveGames(winning('game0001', 1), level('game0002', 2));
    const here = openPage();
    await here.enter('mira_lund');
    await isDone(here);
    const there = openPage();
    here.wonBack('lichess:game0001', 'mate');
    there.wonBack('lichess:game0002', 'held');
    tell();
    for (const { shelf } of [here, there]) {
      expect(shelf().map(({ standing }) => standing)).toEqual(['up', 'up']);
    }
  });

  it('forget together, and nothing that is still on its way comes back', async () => {
    haveGames(winning('game0001', 1));
    const [here, there] = [openPage(), openPage()];
    await here.enter('mira_lund');
    tell();
    vi.setSystemTime(EVENING + DAY);
    haveGames(level('game0002', 0), level('game0003', 0.5));
    const loading = there.refresh();
    here.forget();
    tell();
    await loading;
    expect([here.shelf(), there.shelf(), here.players(), there.players()]).toEqual([
      [],
      [],
      [],
      [],
    ]);
    expect(localStorage.length).toBe(0);
  });
});

describe('a visitor who wants to be forgotten', () => {
  it('leaves nothing behind, not even games that are on their way', async () => {
    haveGames(winning('game0001', 1), level('game0002', 2));
    const kings = openPage();
    await kings.enter('mira_lund');
    const entered = kings.enter('mira_lund');
    kings.forget();
    expect(await entered).toEqual({ kind: 'stopped' });
    expect([kings.shelf(), kings.players(), kings.habits()]).toEqual([[], [], []]);
    expect(kings.next()).toBeUndefined();
    expect(kings.search()).toEqual({ state: 'idle' });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(localStorage.length).toBe(0);
  });

  it('can start again at once', async () => {
    haveGames(winning('game0001', 1), level('game0002', 2));
    const kings = openPage();
    await kings.enter('mira_lund');
    kings.forget();
    expect(await kings.enter('mira_lund')).toEqual({ kind: 'added', kings: 2 });
    await isDone(kings);
  });
});

it('talks to the two chess sites and to nobody else', async () => {
  haveGames(winning('game0001', 1), level('game0002', 2));
  const kings = openPage();
  await kings.enter('mira_lund');
  await isDone(kings);
  await kings.refresh();
  kings.wonBack('lichess:game0001', 'mate');
  const hosts = new Set(asked().map(({ host }) => host));
  expect([...hosts].sort()).toEqual(['api.chess.com', 'lichess.org']);
});
