import { findPlayers, loadGames } from './players';
import { chessComStats, chessComUser, lichessGame, lichessUser, perLine, sites } from './samples';

const LICHESS = 'https://lichess.org/api/user/mira_lund';
const CHESS_COM = 'https://api.chess.com/pub/player/mira_lund';
const BOTH = {
  [LICHESS]: lichessUser(),
  [CHESS_COM]: chessComUser(),
  [`${CHESS_COM}/stats`]: chessComStats(),
};

const answerWith = (answers: Record<string, unknown>) =>
  vi.spyOn(globalThis, 'fetch').mockImplementation(sites(answers));
const asked = () => vi.mocked(fetch).mock.calls.map(([address]) => String(address));

describe('findPlayers', () => {
  afterEach(() => vi.restoreAllMocks());

  it('finds a name on both sites, with everything that tells the two apart', async () => {
    answerWith(BOTH);

    expect(await findPlayers('mira_lund')).toEqual([
      { site: 'chess.com', name: 'Mira_Lund', rating: 812, lastSeen: Date.UTC(2026, 11, 26, 21) },
      { site: 'lichess', name: 'Mira_Lund', rating: 1391, lastSeen: Date.UTC(2026, 11, 24, 20) },
    ]);
  });

  it('puts the player first who was seen last', async () => {
    answerWith({ ...BOTH, [LICHESS]: lichessUser({ seenAt: Date.UTC(2026, 11, 27) }) });

    expect((await findPlayers('mira_lund')).map(({ site }) => site)).toEqual([
      'lichess',
      'chess.com',
    ]);
  });

  it('does not wait for a rating if there is nobody to choose from', async () => {
    answerWith({ ...BOTH, [LICHESS]: 404 });

    expect(await findPlayers('mira_lund')).toMatchObject([
      { site: 'chess.com', name: 'Mira_Lund' },
    ]);
    expect(asked()).toEqual([LICHESS, CHESS_COM]);
  });

  it('does not ask to choose an account without a single game', async () => {
    const unused = lichessUser({ count: { all: 0 }, seenAt: undefined });
    answerWith({ ...BOTH, [LICHESS]: unused });
    expect(await findPlayers('mira_lund')).toMatchObject([{ site: 'chess.com' }]);
    expect(asked()).toEqual([LICHESS, CHESS_COM]);

    answerWith({ ...BOTH, [`${CHESS_COM}/stats`]: {} });
    expect(await findPlayers('mira_lund')).toMatchObject([{ site: 'lichess' }]);

    answerWith({ [LICHESS]: unused });
    expect(await findPlayers('mira_lund')).toMatchObject([{ site: 'lichess', rating: undefined }]);
  });

  it('can do without the rating', async () => {
    answerWith({ ...BOTH, [`${CHESS_COM}/stats`]: 500 });

    expect(await findPlayers('mira_lund')).toMatchObject([{ site: 'chess.com' }, { rating: 1391 }]);
  });

  it('finds nobody if both sites do not know the name', async () => {
    answerWith({});

    expect(await findPlayers('mira_lund')).toEqual([]);
  });

  it('is content with one site if the other one does not answer', async () => {
    answerWith({ ...BOTH, [CHESS_COM]: new TypeError('Failed to fetch') });

    expect(await findPlayers('mira_lund')).toMatchObject([{ site: 'lichess' }]);
  });

  it('does not say that nobody has the name if one site has not answered', async () => {
    answerWith({ [CHESS_COM]: 503 });

    await expect(findPlayers('mira_lund')).rejects.toMatchObject({
      reason: 'offline',
      site: 'chess.com',
    });
  });

  it('asks only the site that a link leads to', async () => {
    answerWith(BOTH);

    expect(await findPlayers('mira_lund', { site: 'lichess' })).toHaveLength(1);
    expect(asked()).toEqual([LICHESS]);
  });

  it('does not find an account that was closed', async () => {
    answerWith({ [LICHESS]: { id: 'mira_lund', username: 'Mira_Lund', disabled: true } });

    expect(await findPlayers('mira_lund')).toEqual([]);
  });

  it('asks nobody about names that cannot exist', async () => {
    answerWith(BOTH);

    for (const name of ['', 'x', 'Mira Lund', '../games', 'mira?max=1', 'm'.repeat(31)]) {
      expect(await findPlayers(name)).toEqual([]);
    }
    expect(asked()).toEqual([]);
  });

  it('survives answers in another shape', async () => {
    answerWith({ [LICHESS]: [] });
    expect(await findPlayers('mira_lund')).toMatchObject([{ site: 'lichess', name: 'mira_lund' }]);
    answerWith({ [CHESS_COM]: 'null' });
    expect(await findPlayers('mira_lund')).toMatchObject([
      { site: 'chess.com', name: 'mira_lund' },
    ]);
  });
});

describe('loadGames', () => {
  afterEach(() => vi.restoreAllMocks());

  const GAMES = 'https://lichess.org/api/games/user/Mira_Lund';
  const MIRA = { site: 'lichess', name: 'Mira_Lund' } as const;

  it('shows the first game while the others are still on their way', async () => {
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({ start: (one) => void (controller = one) });
    const send = (id: string) =>
      controller.enqueue(new TextEncoder().encode(perLine(lichessGame({ id }))));
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(body));
    const arrived: string[] = [];

    const all = loadGames(MIRA, { onGame: ({ id }) => arrived.push(id) });
    send('game1111');
    await vi.waitFor(() => expect(arrived).toEqual(['lichess:game1111']));
    send('game2222');
    controller.close();
    expect(await all).toHaveLength(2);
    expect(arrived).toEqual(['lichess:game1111', 'lichess:game2222']);
  });

  it('sorts by the end of a game, not by its start', async () => {
    const day = (date: number) => Date.UTC(2026, 11, date);
    const quick = lichessGame({ id: 'quick111', createdAt: day(20), lastMoveAt: day(20) + 1 });
    const slow = lichessGame({ id: 'slow1111', createdAt: day(1), lastMoveAt: day(22) });
    answerWith({ [GAMES]: perLine(quick, slow) });

    expect((await loadGames(MIRA)).map(({ id }) => id)).toEqual([
      'lichess:slow1111',
      'lichess:quick111',
    ]);
  });

  it('says so if the player is gone', async () => {
    answerWith({});

    await expect(loadGames(MIRA)).rejects.toMatchObject({ reason: 'not-found', site: 'lichess' });
  });

  it('lets a mistake of the page be a mistake of the page', async () => {
    answerWith({ [GAMES]: perLine(lichessGame()) });
    const onGame = () => {
      throw new TypeError('shelf is undefined');
    };

    await expect(loadGames(MIRA, { onGame })).rejects.toThrow('shelf is undefined');
    expect(await loadGames(MIRA)).toHaveLength(1);
  });
});
