import { loadGames, type LoadOptions, type Player } from './players';
import { chessComGame, sites, WHITE_MATES } from './samples';

const MIRA: Player = { site: 'chess.com', name: 'Mira_Lund' };
const PLAYER = 'https://api.chess.com/pub/player/mira_lund';
const MONTHS = `${PLAYER}/games`;
const SEVEN_PLIES = 'e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#';

type Game = ReturnType<typeof chessComGame>;

/** The site has these games, month by month. All other months are empty. */
const answerWith = (months: Record<string, Game[]>) => {
  const answers = Object.entries(months).map(([month, games]) => [`${MONTHS}/${month}`, { games }]);
  const archives = Object.keys(months).map((month) => `${MONTHS}/${month}`);
  const known = sites({ [`${MONTHS}/archives`]: { archives }, ...Object.fromEntries(answers) });
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (address, options) => {
    const answer = await known(address, options);
    return answer.ok ? answer : new Response('{"games":[]}');
  });
};
const asked = () =>
  vi.mocked(fetch).mock.calls.map(([address]) => String(address).slice(MONTHS.length + 1));
const numbers = async (options?: LoadOptions) =>
  (await loadGames(MIRA, options)).map(({ id }) => Number(id.replace('chess.com:', '')));
const on = (id: number, ...date: [year: number, month: number, day: number]) =>
  chessComGame({ id, endedAt: Date.UTC(date[0], date[1] - 1, date[2], 20) });

describe('games from Chess.com', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.UTC(2026, 11, 27, 18));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('shows a game as the visitor has played it', async () => {
    answerWith({ '2026/12': [chessComGame()] });

    expect(await loadGames(MIRA)).toEqual([
      {
        id: 'chess.com:123456789012',
        from: 'chess.com',
        url: 'https://www.chess.com/game/live/123456789012',
        side: 'white',
        opponent: 'RookieRon',
        myRating: 798,
        opponentRating: 840,
        moves:
          'd2d4 g8f6 c2c4 e7e5 d4e5 f6g4 c1f4 b8c6 g1f3 f8b4 b1d2 d8e7 a2a3 g4e5 a3b4 e5d3'.split(
            ' ',
          ),
        result: 'lost',
        ending: 'mate',
        speed: 'rapid',
        playedAt: Date.UTC(2026, 11, 20, 19, 10),
      },
    ]);
  });

  it.each([
    ['win', 'checkmated', 'won', 'mate'],
    ['timeout', 'win', 'lost', 'time'],
    ['resigned', 'win', 'lost', 'resigned'],
    ['abandoned', 'win', 'lost', 'left'],
    ['lose', 'win', 'lost', 'unknown'],
    ['timevsinsufficient', 'timevsinsufficient', 'drawn', 'draw'],
    ['50move', '50move', 'drawn', 'draw'],
  ])('knows what %s against %s means', async (mine, theirs, result, ending) => {
    answerWith({ '2026/12': [chessComGame({ results: [mine, theirs] })] });

    expect(await loadGames(MIRA)).toMatchObject([{ result, ending }]);
  });

  it('starts with the newest game, and asks for one month if that is enough', async () => {
    answerWith({
      '2026/11': [on(1, 2026, 11, 30)],
      '2026/12': [on(2, 2026, 12, 2), on(3, 2026, 12, 9), on(4, 2026, 12, 24)],
    });
    const arrived: string[] = [];

    expect(await numbers({ limit: 2, onGame: ({ id }) => arrived.push(id) })).toEqual([4, 3]);
    expect(arrived).toEqual(['chess.com:4', 'chess.com:3']);
    expect(asked()).toEqual(['2026/12']);
  });

  it('stops at once if the page has seen enough', async () => {
    answerWith({ '2026/12': [on(1, 2026, 12, 2), on(2, 2026, 12, 9)] });
    const enough = new AbortController();
    const arrived: string[] = [];
    const onGame = ({ id }: { id: string }) => {
      arrived.push(id);
      enough.abort();
    };

    await expect(loadGames(MIRA, { onGame, signal: enough.signal })).rejects.toThrow(/abort/i);
    expect(arrived).toEqual(['chess.com:2']);
    expect(asked()).toEqual(['2026/12']);
  });

  it('goes back month by month until there are enough games', async () => {
    answerWith({
      '2025/02': [on(1, 2025, 2, 1)],
      '2026/08': [on(2, 2026, 8, 3), on(3, 2026, 8, 4)],
      '2026/12': [on(4, 2026, 12, 24)],
    });

    expect(await numbers({ limit: 3 })).toEqual([4, 3, 2]);
    expect(asked()).toEqual(['2026/12', '2026/11', 'archives', '2026/08']);
  });

  it('stops after six months, so nobody waits for a dozen answers', async () => {
    const months = Array.from({ length: 12 }, (_, month) => [
      `2026/${String(month + 1).padStart(2, '0')}`,
      [on(month + 1, 2026, month + 1, 5)],
    ]);
    answerWith(Object.fromEntries(months));

    expect(await numbers()).toEqual([12, 11, 10, 9, 8, 7]);
  });

  it('needs one request for a returning visitor', async () => {
    answerWith({
      '2026/11': [on(1, 2026, 11, 30)],
      '2026/12': [on(2, 2026, 12, 20), on(3, 2026, 12, 24)],
    });

    expect(await numbers({ since: Date.UTC(2026, 11, 20, 20) })).toEqual([3]);
    expect(await numbers({ since: Date.UTC(2026, 11, 24, 20) })).toEqual([]);
    expect(asked()).toEqual(['2026/12', '2026/12']);
  });

  it('goes back no further than to the last game that is known', async () => {
    answerWith({
      '2026/09': [on(1, 2026, 9, 30)],
      '2026/10': [on(2, 2026, 10, 20), on(3, 2026, 10, 30)],
      '2026/12': [on(4, 2026, 12, 24)],
    });

    expect(await numbers({ since: Date.UTC(2026, 9, 20, 20) })).toEqual([4, 3]);
    expect(asked()).toEqual(['2026/12', '2026/11', 'archives', '2026/10']);
  });

  it('looks at the month before as well if the last game ended when a month began', async () => {
    answerWith({ '2026/11': [on(1, 2026, 11, 30)], '2026/12': [] });
    await numbers({ since: Date.UTC(2026, 11, 1, 5) });

    expect(asked()).toEqual(['2026/12', '2026/11']);
  });

  it('leaves out what is no finished game of normal chess, and keeps the others', async () => {
    const standing =
      '[SetUp "1"]\n[FEN "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/R1BQKBNR w KQkq - 0 1"]\n';
    const nobody = { username: 'Somebody', rating: 900, result: 'win' };
    answerWith({
      '2026/12': [
        chessComGame({ id: 1 }),
        chessComGame({ record: { rules: 'chess960' } }),
        chessComGame({ headers: standing }),
        chessComGame({ moves: SEVEN_PLIES }),
        chessComGame({ moves: WHITE_MATES.replace('Nxe5', 'Nxe6') }),
        chessComGame({ results: ['aborted', 'aborted'] }),
        chessComGame({ record: { white: nobody } }),
        chessComGame({ record: { white: null } }),
        chessComGame({ record: { pgn: undefined } }),
        chessComGame({ record: { pgn: `[Event "x"]\n\n1. e4 ${'{'.repeat(200_000)}` } }),
        chessComGame({ record: { url: 'javascript:alert(1)' } }),
        null as unknown as Game,
        chessComGame({ id: 2, endedAt: Date.UTC(2026, 11, 26) }),
      ],
    });

    expect(await numbers()).toEqual([2, 1]);
  });

  it('has an empty list for somebody who has never played', async () => {
    answerWith({});

    expect(await loadGames(MIRA)).toEqual([]);
  });
});
