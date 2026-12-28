// Made-up players and games for the tests, in exactly the shape in which the two sites send them.
import type { Color } from '../../../../api/src/contract';

/** White wins */
export const WHITE_MATES = 'e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 Bxd1 Bxf7+ Ke7 Nd5#';
/** Black wins */
export const BLACK_MATES = 'd4 Nf6 c4 e5 dxe5 Ng4 Bf4 Nc6 Nf3 Bb4+ Nbd2 Qe7 a3 Ngxe5 axb4 Nd3#';

export const lichessUser = (changes: object = {}) => ({
  id: 'mira_lund',
  username: 'Mira_Lund',
  perfs: {
    bullet: { games: 12, rating: 1204, rd: 98, prog: -12, prov: true },
    blitz: { games: 640, rating: 1391, rd: 45, prog: 8 },
    rapid: { games: 88, rating: 1502, rd: 60, prog: 21 },
    puzzle: { games: 2210, rating: 1893, rd: 71, prog: 0 },
    storm: { runs: 9, score: 21 },
  },
  createdAt: Date.UTC(2023, 2, 4),
  seenAt: Date.UTC(2026, 11, 24, 20),
  playTime: { total: 412_000, tv: 0 },
  url: 'https://lichess.org/@/Mira_Lund',
  count: { all: 752, rated: 701, draw: 31, loss: 370, win: 351, playing: 0, import: 0, me: 0 },
  ...changes,
});

/** Black, Mira_Lund, has lost. */
export const lichessGame = (changes: object = {}) => ({
  id: 'aB3dE6gH',
  rated: true,
  variant: 'standard',
  speed: 'blitz',
  perf: 'blitz',
  createdAt: Date.UTC(2026, 11, 20, 19, 0),
  lastMoveAt: Date.UTC(2026, 11, 20, 19, 6),
  status: 'mate',
  source: 'pool',
  players: {
    white: lichessPlayer('RookieRon', 1420),
    black: lichessPlayer('Mira_Lund', 1397),
  },
  winner: 'white',
  moves: WHITE_MATES,
  clock: { initial: 180, increment: 2, totalTime: 260 },
  ...changes,
});

export const lichessPlayer = (name: string, rating: number) => ({
  user: { name, id: name.toLowerCase() },
  rating,
  ratingDiff: 6,
});

/** An analysis with one entry for every half-move, in which White is winning more and more */
export const analysis = (plies: number): object[] =>
  Array.from({ length: plies }, (_, ply) => ({ eval: 20 + ply * 40 }));

export const chessComUser = (changes: object = {}) => ({
  avatar: 'https://images.chesscomfiles.com/uploads/v1/user/1.1.200x200o.1.png',
  player_id: 1,
  '@id': 'https://api.chess.com/pub/player/mira_lund',
  url: 'https://www.chess.com/member/Mira_Lund',
  username: 'mira_lund',
  followers: 3,
  country: 'https://api.chess.com/pub/country/SE',
  last_online: Date.UTC(2026, 11, 26, 21) / 1000,
  joined: Date.UTC(2021, 5, 1) / 1000,
  status: 'basic',
  is_streamer: false,
  verified: false,
  league: 'Wood',
  streaming_platforms: [],
  ...changes,
});

export const chessComStats = () => ({
  chess_rapid: {
    last: { rating: 812, date: Date.UTC(2026, 11, 26) / 1000, rd: 40 },
    record: { win: 210, loss: 240, draw: 20 },
  },
  chess_blitz: {
    last: { rating: 655, date: Date.UTC(2026, 5, 2) / 1000, rd: 90 },
    record: { win: 11, loss: 19, draw: 0 },
  },
  chess960_daily: {
    last: { rating: 1100, date: 1, rd: 90 },
    record: { win: 900, loss: 900, draw: 9 },
  },
  tactics: { highest: { rating: 1500, date: 1 }, lowest: { rating: 400, date: 1 } },
});

interface ChessComChanges {
  id?: number;
  moves?: string;
  /** Results of White and Black, as the site names them */
  results?: [white: string, black: string];
  /** Milliseconds since 1970 */
  endedAt?: number;
  mira?: Color;
  headers?: string;
  record?: object;
}

/** Without changes, White, Mira_Lund, has lost. */
export function chessComGame({
  id = 123_456_789_012,
  moves = BLACK_MATES,
  results = ['checkmated', 'win'],
  endedAt = Date.UTC(2026, 11, 20, 19, 10),
  mira = 'white',
  headers = '',
  record = {},
}: ChessComChanges = {}) {
  const mine = { username: 'Mira_Lund', '@id': 'https://api.chess.com/pub/player/mira_lund' };
  const other = { username: 'RookieRon', '@id': 'https://api.chess.com/pub/player/rookieron' };
  const [white, black] = mira === 'white' ? [mine, other] : [other, mine];
  return {
    url: `https://www.chess.com/game/live/${id}`,
    pgn: `[Event "Live Chess"]\n[Site "Chess.com"]\n[White "${white.username}"]\n[Black "${black.username}"]\n${headers}[TimeControl "600"]\n[Termination "RookieRon won by checkmate"]\n[Link "https://www.chess.com/game/live/${id}"]\n\n${withClocks(moves)} 0-1\n`,
    time_control: '600',
    end_time: endedAt / 1000,
    rated: true,
    accuracies: { white: 61.2, black: 80.4 },
    tcn: 'lBZJ',
    uuid: '0a1b2c3d-1111-11f1-8222-0123456789ab',
    initial_setup: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    fen: 'r1b1k2r/ppppqppp/2n5/8/1PP2B2/3n1N2/1P1NPPPP/R2QKB1R w KQkq - 1 9',
    time_class: 'rapid',
    rules: 'chess',
    white: { rating: 798, result: results[0], uuid: '1', ...white },
    black: { rating: 840, result: results[1], uuid: '2', ...black },
    eco: 'https://www.chess.com/openings/Budapest-Gambit',
    ...record,
  };
}

/** '1. d4 {[%clk 0:09:58.1]} 1... Nf6 {[%clk 0:09:55]}' */
const withClocks = (moves: string): string =>
  moves
    .split(' ')
    .map(
      (move, ply) =>
        `${Math.floor(ply / 2) + 1}${ply % 2 ? '...' : '.'} ${move} {[%clk 0:09:5${ply % 10}.1]}`,
    )
    .join(' ');

export const perLine = (...records: unknown[]): string =>
  records.map((record) => `${JSON.stringify(record)}\n`).join('');

/** Answers like the two sites. The keys are addresses, without a question mark and what follows. A number is a status. */
export const sites =
  (answers: Record<string, unknown>) =>
  async (address: string | URL | Request, options?: RequestInit): Promise<Response> => {
    options?.signal?.throwIfAborted();
    const answer = answers[String(address).split('?')[0]] ?? 404;
    if (typeof answer === 'number') return new Response('{"error":"No"}', { status: answer });
    if (answer instanceof Error) throw answer;
    return new Response(typeof answer === 'string' ? answer : JSON.stringify(answer));
  };
