import { loadLinked, readEntry, readPasted } from './entry';
import { BLACK_MATES, WHITE_MATES } from './samples';

const pgn = (moves: string, headers: Record<string, string> = {}) =>
  `${Object.entries(headers)
    .map(([name, value]) => `[${name} "${value}"]\n`)
    .join('')}\n${moves}`;
/** Nobody is mated here */
const OPEN_GAME = 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5';

describe('readEntry', () => {
  it.each(['mira_lund', '  Mira-Lund ', '@mira_lund', 'e4', '1200'])(
    'takes %j for a name',
    (text) => {
      expect(readEntry(text)).toEqual({ kind: 'name', name: text.trim().replace('@', '') });
    },
  );

  it.each([
    ['https://lichess.org/@/Mira_Lund', 'lichess'],
    ['lichess.org/@/Mira_Lund/perf/blitz', 'lichess'],
    ['https://www.chess.com/member/Mira_Lund', 'chess.com'],
    ['chess.com/de/member/Mira_Lund?tab=games', 'chess.com'],
  ])('reads the player from %s', (text, site) => {
    expect(readEntry(text)).toEqual({ kind: 'name', name: 'Mira_Lund', site });
  });

  it.each([
    'https://lichess.org/aB3dE6gH',
    'lichess.org/aB3dE6gH/black#23',
    'https://lichess.org/aB3dE6gHs3cr',
    'I lost this: https://lichess.org/aB3dE6gH.',
    'My game (https://lichess.org/aB3dE6gH) was sad',
  ])('reads the game on Lichess from %s', (text) => {
    expect(readEntry(text)).toEqual({
      kind: 'link',
      site: 'lichess',
      id: 'aB3dE6gH',
      url: 'https://lichess.org/aB3dE6gH',
    });
  });

  it.each([
    ['https://www.chess.com/game/live/123456789012?username=mira_lund', 'game/live/123456789012'],
    ['https://www.chess.com/live/game/123456789012', 'live/game/123456789012'],
    ['chess.com/game/123456789012#5', 'game/123456789012'],
    ['https://www.chess.com/game/computer/123456789', 'game/computer/123456789'],
    ['https://www.chess.com/analysis/game/daily/12345678/review', 'analysis/game/daily/12345678'],
    [
      'Check out this #chess game: mira_lund vs rookieron - https://www.chess.com/game/live/0a1b2c3d-1111-11f1-8222-0123456789ab',
      'game/live/0a1b2c3d-1111-11f1-8222-0123456789ab',
    ],
  ])('reads the game on Chess.com from %s', (text, place) => {
    const [id] = place.split('/').slice(-1);
    const url = `https://www.chess.com/${place}`;
    expect(readEntry(text)).toEqual({ kind: 'link', site: 'chess.com', id, url });
  });

  it.each([
    pgn('1. e4 e5 2. Nf3', { Site: 'https://lichess.org/aB3dE6gH', White: 'Mira_Lund' }),
    '1.e4 e5 2.Nf3 Nc6',
    'e2e4 e7e5',
    '1. e4 e5 2. Sf3 Sc6',
    '1. ♘f3 d5 2. g3',
  ])('knows a game when it sees one: %j', (text) => {
    expect(readEntry(text)).toEqual({ kind: 'game', text });
  });

  it.each([
    '',
    '   ',
    'x',
    'Mira Lund',
    'https://example.org/aB3dE6gH',
    'https://notlichess.org/aB3dE6gH',
    'https://example.org/lichess.org/aB3dE6gH',
    'https://lichess.org/',
    'https://lichess.org/training/12345',
    'https://lichess.org/study/aB3dE6gH/aB3dE6gH',
    'https://www.chess.com/puzzles/problem/123456',
    'a1ex vs b2b0mber',
  ])('makes nothing of %j', (text) => {
    expect(readEntry(text)).toEqual({ kind: 'nothing' });
  });
});

describe('readPasted', () => {
  it('gives a lost game to the loser', () => {
    const headers = {
      White: 'Lund, Mira',
      Black: 'RookieRon',
      WhiteElo: '1480',
      BlackElo: '1512?',
    };

    expect(readPasted(pgn(`${WHITE_MATES} 1-0`, headers))).toMatchObject({
      from: 'pasted',
      side: 'black',
      opponent: 'Lund Mira',
      myRating: undefined,
      opponentRating: 1480,
      result: 'lost',
      ending: 'mate',
    });
  });

  it('gives it to the player with the name, or to the side that somebody chose', () => {
    const text = pgn(`${BLACK_MATES} 0-1`, { White: 'RookieRon', Black: 'Mira_Lund' });

    expect(readPasted(text)).toMatchObject({ side: 'white', result: 'lost' });
    expect(readPasted(text, { name: 'mira_lund' })).toMatchObject({ side: 'black', result: 'won' });
    expect(readPasted(text, { name: 'somebody' })).toMatchObject({ side: 'white' });
    expect(readPasted(text, { side: 'white', name: 'mira_lund' })).toMatchObject({ side: 'white' });
  });

  it.each([
    ['0-1', 'Time forfeit', 'time'],
    ['0-1', 'timelord won by resignation', 'resigned'],
    ['0-1', 'RookieRon won on time', 'time'],
    ['0-1', 'RookieRon won - game abandoned', 'left'],
    ['0-1', 'Normal', 'resigned'],
    ['0-1', '', 'unknown'],
    ['1/2-1/2', 'Game drawn by agreement', 'draw'],
  ])('knows how a game with the result %s and the note %j ended', (result, Termination, ending) => {
    expect(readPasted(pgn(`${OPEN_GAME} ${result}`, { Termination })).ending).toBe(ending);
  });

  it('takes a game without a result as lost by the player who had to move', () => {
    expect(readPasted(OPEN_GAME)).toMatchObject({ side: 'white', result: 'lost', opponent: '' });
    expect(readPasted(`${OPEN_GAME} O-O`)).toMatchObject({ side: 'black', result: 'lost' });
    expect(readPasted(OPEN_GAME, { side: 'black' })).toMatchObject({
      side: 'black',
      result: 'lost',
    });
  });

  it('sees a stalemate that nobody wrote down', () => {
    const stalemate =
      'e3 a5 Qh5 Ra6 Qxa5 h5 h4 Rah6 Qxc7 f6 Qxd7+ Kf7 Qxb7 Qd3 Qxb8 Qh7 Qxc8 Kg6 Qe6';

    expect(readPasted(stalemate)).toMatchObject({ result: 'drawn', ending: 'draw' });
  });

  it('has one short name for the same game, and another one for the other side', () => {
    const [first, again, other] = [
      readPasted(OPEN_GAME),
      readPasted(`1. ${OPEN_GAME} *`),
      readPasted(OPEN_GAME, { side: 'black' }),
    ];

    expect(first.id).toMatch(/^pasted:[a-z\d]{1,7}$/);
    expect(again.id).toBe(first.id);
    expect(other.id).not.toBe(first.id);
  });

  it('says what is wrong with a game that nobody can read', () => {
    const read = () => readPasted('1. e4 e5 2. Nf9');

    expect(read).toThrow(expect.objectContaining({ name: 'GamesProblem', reason: 'unreadable' }));
    expect(read).toThrow(/^Move 2 for White, Nf9, is not possible/);
  });

  it('refuses a game that has hardly begun', () => {
    expect(() => readPasted('1. f3 e5 2. g4 Qh4#')).toThrow(
      expect.objectContaining({ reason: 'not-supported' }),
    );
  });
});

describe('a link to a game on Chess.com', () => {
  afterEach(() => vi.restoreAllMocks());

  it('cannot be loaded, and nobody is asked', async () => {
    const fetching = vi.spyOn(globalThis, 'fetch');
    const link = { site: 'chess.com', id: '123456789012', url: '' } as const;

    await expect(loadLinked(link)).rejects.toMatchObject({
      reason: 'not-supported',
      site: 'chess.com',
    });
    expect(fetching).not.toHaveBeenCalled();
  });
});
