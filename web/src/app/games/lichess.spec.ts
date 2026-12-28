import { loadLinked } from './entry';
import { loadGames, type Player } from './players';
import {
  analysis,
  BLACK_MATES,
  lichessGame,
  lichessPlayer,
  perLine,
  sites,
  WHITE_MATES,
} from './samples';

const MIRA: Player = { site: 'lichess', name: 'Mira_Lund' };
const GAMES = 'https://lichess.org/api/games/user/Mira_Lund';
const ONE_GAME = 'https://lichess.org/api/games/export/_ids';
const LINK = { site: 'lichess', id: 'aB3dE6gH', url: 'https://lichess.org/aB3dE6gH' } as const;

const answerWith = (answers: Record<string, unknown>) =>
  vi.spyOn(globalThis, 'fetch').mockImplementation(sites(answers));
const load = async (...changes: object[]) => {
  answerWith({ [GAMES]: perLine(...changes.map(lichessGame)) });
  return loadGames(MIRA);
};
const question = (call: number) =>
  new URL(String(vi.mocked(fetch).mock.calls[call][0])).searchParams;

describe('games from Lichess', () => {
  afterEach(() => vi.restoreAllMocks());

  it('shows a game as the visitor has played it', async () => {
    const [game] = await load({});

    expect(game).toEqual({
      id: 'lichess:aB3dE6gH',
      from: 'lichess',
      url: 'https://lichess.org/aB3dE6gH/black',
      side: 'black',
      opponent: 'RookieRon',
      myRating: 1397,
      opponentRating: 1420,
      moves: 'e2e4 e7e5 g1f3 d7d6 f1c4 c8g4 b1c3 g7g6 f3e5 g4d1 c4f7 e8e7 c3d5'.split(' '),
      result: 'lost',
      ending: 'mate',
      speed: 'blitz',
      playedAt: Date.UTC(2026, 11, 20, 19, 6),
      scores: undefined,
    });
  });

  it.each([
    ['resign', 'white', 'lost', 'resigned'],
    ['resign', 'black', 'won', 'resigned'],
    ['outoftime', 'white', 'lost', 'time'],
    ['outoftime', undefined, 'drawn', 'draw'],
    ['timeout', 'white', 'lost', 'left'],
    ['stalemate', undefined, 'drawn', 'draw'],
    ['cheat', 'white', 'lost', 'unknown'],
  ])('knows what %s means if the winner is %s', async (status, winner, result, ending) => {
    expect(await load({ status, winner })).toMatchObject([{ result, ending }]);
  });

  it('takes the scores that are there already, with the mate at the end as a mate in one', async () => {
    const complete = analysis(13);
    const lastIsZero = [...complete.slice(0, 11), { mate: 1 }, { mate: 0 }];
    const lastIsMissing = lastIsZero.slice(0, 12);

    const games = await load({ analysis: lastIsZero }, { analysis: lastIsMissing });
    for (const { scores } of games) {
      expect(scores).toHaveLength(13);
      expect(scores?.slice(0, 2)).toEqual([{ cp: 20 }, { cp: 60 }]);
      expect(scores?.slice(-2)).toEqual([{ mate: 1 }, { mate: 1 }]);
    }
    const [won] = await load({ analysis: analysis(16), winner: 'black', moves: BLACK_MATES });
    expect(won.scores?.at(-1)).toEqual({ mate: -1 });
  });

  it('takes no scores if some are missing', async () => {
    const hole = analysis(13).map((entry, ply) => (ply === 4 ? { best: 'g1f3' } : entry));

    const games = await load(
      { analysis: analysis(9), status: 'resign' },
      { analysis: hole, status: 'resign' },
      { analysis: 'none' },
    );
    expect(games.map(({ scores }) => scores)).toEqual([undefined, undefined, undefined]);
  });

  it('leaves out what is no finished game of normal chess, and keeps the others', async () => {
    const mira = lichessPlayer('Mira_Lund', 1397);
    const good = [lichessGame({ id: 'first111' }), lichessGame({ id: 'second22' })].map((game) =>
      perLine(game),
    );
    const bad = [
      { variant: 'crazyhouse' },
      { variant: 'fromPosition', initialFen: '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1' },
      { status: 'started', winner: undefined },
      { status: 'constructor' },
      { moves: 'e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#' },
      { moves: WHITE_MATES.replace('Nxe5', 'Nxe6') },
      { moves: null },
      { players: { white: mira, black: mira } },
      { players: 'nobody' },
      { id: '../../evil' },
      { lastMoveAt: 'yesterday' },
    ];
    const broken = ['{"id":"broken', '[]', 'null', '7'].join('\n');
    answerWith({ [GAMES]: `${good[0]}${perLine(...bad.map(lichessGame))}${broken}\n${good[1]}` });

    expect((await loadGames(MIRA)).map(({ id }) => id)).toEqual([
      'lichess:first111',
      'lichess:second22',
    ]);
  });

  it('keeps only harmless letters of a name, and not too many', async () => {
    const { black } = lichessGame().players;
    const white = lichessPlayer('<img src=x onerror=alert(1)> Zoë "Z" [url]', 1200);
    const long = lichessPlayer('x'.repeat(500), 1200);

    const games = await load({ players: { white, black } }, { players: { white: long, black } });
    expect(games.map(({ opponent }) => opponent)).toEqual([
      'img srcx onerroralert1 Zoë Z url',
      'x'.repeat(40),
    ]);
  });

  it('has no rating if it is no whole number with four digits at most', async () => {
    const { black } = lichessGame().players;
    const ratings = [1420, '1420', 1420.5, -5, 0, 123_456, null];

    const players = ratings.map((rating) => ({ white: { user: { name: 'Ron' }, rating }, black }));
    const games = await load(...players.map((both) => ({ players: both })));
    expect(games.map(({ opponentRating }) => opponentRating)).toEqual([1420, ...Array(6)]);
  });

  it('names the computer, and has no name for somebody without an account', async () => {
    const { black } = lichessGame().players;

    const games = await load(
      { players: { white: { aiLevel: 3 }, black } },
      { players: { white: {}, black } },
    );
    expect(games.map(({ opponent }) => opponent)).toEqual(['Stockfish level 3', '']);
    expect(games[0].opponentRating).toBeUndefined();
  });

  it('finds a new game that started before the last one ended', async () => {
    const since = Date.UTC(2026, 11, 20, 19, 0);
    answerWith({
      [GAMES]: perLine(
        lichessGame({ id: 'longgame', createdAt: since - 3_600_000, lastMoveAt: since + 60_000 }),
        lichessGame({ id: 'oldgame1', createdAt: since - 4_000_000, lastMoveAt: since }),
      ),
    });

    expect((await loadGames(MIRA, { since })).map(({ id }) => id)).toEqual(['lichess:longgame']);
    expect(Number(question(0).get('since'))).toBeLessThan(since - 12 * 3_600_000);
  });

  it('asks for as many games as the page wants, and for the scores', async () => {
    answerWith({ [GAMES]: '' });
    expect(await loadGames(MIRA)).toEqual([]);
    await loadGames(MIRA, { limit: 5 });

    expect([question(0).get('max'), question(1).get('max')]).toEqual(['30', '5']);
    expect(question(0).get('evals')).toBe('true');
    expect(question(0).has('since')).toBe(false);
  });
});

describe('a link to a game on Lichess', () => {
  afterEach(() => vi.restoreAllMocks());

  it('belongs to the loser, to the player with the name, or to the side that somebody chose', async () => {
    answerWith({ [ONE_GAME]: perLine(lichessGame()) });

    expect(await loadLinked(LINK)).toMatchObject({ side: 'black', result: 'lost' });
    expect(await loadLinked(LINK, { name: 'rookieron' })).toMatchObject({
      side: 'white',
      result: 'won',
    });
    expect(await loadLinked(LINK, { name: 'somebody' })).toMatchObject({ side: 'black' });
    expect(await loadLinked(LINK, { side: 'white', name: 'Mira_Lund' })).toMatchObject({
      side: 'white',
    });
    expect(vi.mocked(fetch).mock.calls[0][1]).toMatchObject({ method: 'POST', body: 'aB3dE6gH' });
  });

  it('says why there is no game', async () => {
    answerWith({ [ONE_GAME]: '' });
    await expect(loadLinked(LINK)).rejects.toMatchObject({ reason: 'not-found' });
    answerWith({ [ONE_GAME]: perLine(lichessGame({ variant: 'chess960' })) });
    await expect(loadLinked(LINK)).rejects.toMatchObject({ reason: 'not-supported' });
    answerWith({ [ONE_GAME]: perLine(lichessGame({ status: 'started', winner: undefined })) });
    await expect(loadLinked(LINK)).rejects.toMatchObject({ reason: 'not-supported' });
  });

  it('does not take a login page for a lost connection', async () => {
    const login = { ok: false, status: 0, type: 'opaqueredirect' } as Response;
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(login);

    await expect(loadLinked(LINK)).rejects.toMatchObject({ reason: 'not-supported' });
    expect(vi.mocked(fetch).mock.calls[0][1]).toMatchObject({ redirect: 'manual' });
  });
});
