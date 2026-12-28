// A short game that is written down, for the tests: the Italian Game, and a fork on f7 at the end.
import type { PlayedGame } from '../games/game';
import type { Chance, Habit, Reply, SealedNote, Start, Thought } from './contract';
import type { Report, Written } from './course';

export const START: Start = {
  opening: 'Italian Game',
  moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'],
  fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
};

export const habit = (changes: Partial<Habit> = {}): Habit => ({
  pattern: 'fork',
  chances: 9,
  seen: 3,
  ...changes,
});
export const REPORT: Report = { pupil: 'you', games: 12, habits: [habit()] };

export const sealed = (willSee = false): SealedNote => ({
  note: {
    pupil: 'you',
    pattern: 'fork',
    willSee,
    text: 'You will overlook the fork at first.',
    writtenAt: '2026-12-28T11:34:00.000Z',
  },
  secret: 'A1',
  seal: '7F3A91C2'.repeat(8),
});
export const written = (willSee = false): Written => ({
  step: 'written',
  report: REPORT,
  sealed: sealed(willSee),
  start: START,
});

const thought = (changes: Partial<Thought>): Thought => ({
  fen: START.fen,
  number: 4,
  uci: 'f8c5',
  san: 'Bc5',
  kind: 'lead',
  plan: { from: 'f3', to: 'f7', targets: ['d8', 'h8'] },
  hope: 40,
  looked: 200,
  text: 'I want your knight on f7.',
  ...changes,
});

export const CHANCE: Chance = {
  pattern: 'fork',
  fen: 'r1bqk2r/pppp1pp1/2n2n1p/2b1p1N1/2B1P3/3P4/PPP2PPP/RNBQK2R w KQkq - 0 6',
  uci: 'g5f7',
  san: 'Nxf7',
  links: [
    ['f7', 'd8'],
    ['f7', 'h8'],
  ],
  text: "Your knight on f7 attacks Black's queen on d8 and the rook on h8 at the same time.",
  prize: 'It wins a rook.',
  hints: ['One of your moves attacks two things at the same time.', 'Look at your knight on g5.'],
};

/** After 4. d3 */
export const LEAD: Reply = { uci: 'f8c5', thought: thought({}) };
/** After 5. Ng5 */
export const OFFER: Reply = {
  uci: 'h7h6',
  thought: thought({ number: 5, uci: 'h7h6', san: 'h6', kind: 'offer', hope: 100, looked: 310 }),
  chance: CHANCE,
};

export const playedGame = (changes: Partial<PlayedGame> = {}): PlayedGame => ({
  id: 'lichess:aB3dE6gH',
  from: 'lichess',
  side: 'white',
  opponent: 'RookieRon',
  moves: ['e2e4', 'e7e5', 'g1f3', 'b8c6'],
  result: 'lost',
  ending: 'resigned',
  speed: 'rapid',
  ...changes,
});
