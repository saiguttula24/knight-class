import type { Evaluation } from '../../../../api/src/contract';
import type { PlayedGame } from '../games/game';

// What the parts of the teaching game expect from each other. The pupil always has White.

/** What a pupil can overlook. The names are those of the finder in the API. */
export type Pattern = 'fork' | 'pin' | 'discovered-attack';

export interface CompareOptions {
  lines: number;
  depth: number;
  /** Milliseconds, at most */
  time?: number;
  /** Forgets earlier searches first, so that a shallow look does not know what a deep one has found */
  isFresh?: boolean;
  signal?: AbortSignal;
}

/** The best moves of a position, the strongest first, each with its score from White's side. `Engine.compare` fits. */
export type Compare = (fen: string, options: CompareOptions) => Promise<Evaluation[]>;

// ---------------------------------------------------------------- the opponent that plays to teach

export interface Start {
  /** 'Italian Game' */
  opening: string;
  /** SAN, from the first move of the game to the position in `fen` */
  moves: string[];
  /** The pupil takes over here. White is to move, and nobody is ahead. */
  fen: string;
}

/** Where a piece of the pupil should go, and what it will attack from there */
export interface Plan {
  /** The square on which the piece stands now */
  from: string;
  to: string;
  targets: string[];
}

/** Why the opponent made a move. Shown after the game, never before. */
export interface Thought {
  /** The position before the move */
  fen: string;
  /** 7 for 7… Nc6 */
  number: number;
  uci: string;
  san: string;
  /**
   * lead: comes closer to the plan. wait: a normal move, and the plan stays possible.
   * change: a new plan, because the old one is gone. offer: the move that gives the chance.
   */
  kind: 'lead' | 'wait' | 'change' | 'offer';
  plan?: Plan;
  /** Its own estimate that the chance comes within the next three moves, 0 to 100. 100 for an offer. */
  hope: number;
  /** So many positions it has looked at for this move */
  looked: number;
  /** One or two short sentences in the first person, true by construction: 'I want your knight on c7. So I leave d5 free.' */
  text: string;
}

/** The pupil is to move, and one move is clearly the best because it uses the pattern. */
export interface Chance {
  pattern: Pattern;
  fen: string;
  uci: string;
  san: string;
  /** What belongs together on the board after the move, for the drawing: the attacker with each of its targets */
  links: [from: string, to: string][];
  /** 'Your knight on c7 attacks Black's king on e8 and the rook on a8 at the same time. That is a fork.' */
  text: string;
  /** 'It wins a rook.' */
  prize?: string;
  /** The first hint names no square. The second one names the piece. Neither names the move. */
  hints: [string, string];
}

export interface Reply {
  uci: string;
  thought: Thought;
  chance?: Chance;
}

export interface Verdict {
  /** as-good: another move that is about as strong */
  kind: 'seen' | 'as-good' | 'overlooked';
  /** One sentence about the move of the pupil */
  text: string;
}

/** One opponent plays one game. It keeps its plan from move to move. */
export interface TeachingOpponent {
  begin(pattern: Pattern): Start;
  /** The answer to the position. The pupil has just moved, so Black is to move. */
  reply(fen: string, signal?: AbortSignal): Promise<Reply>;
  judge(chance: Chance, uci: string, signal?: AbortSignal): Promise<Verdict>;
}

export type CreateOpponent = (compare: Compare, random?: () => number) => TeachingOpponent;

// ---------------------------------------------------------------- what the coach knows about the pupil

/** A chance for a pattern in a game that is over */
export interface PastChance {
  pattern: Pattern;
  ply: number;
  fen: string;
  best: string;
  played: string;
  wasSeen: boolean;
}

export interface ReadGame {
  game: PlayedGame;
  /** The chance to win for the pupil, 0 to 100: before the first move, and after every half-move */
  line: number[];
  chances: PastChance[];
}

export interface Habit {
  pattern: Pattern;
  chances: number;
  seen: number;
}

export interface ReadOptions {
  /** Gets every game as soon as it is read */
  onGame?: (read: ReadGame) => void;
  signal?: AbortSignal;
}

export type ReadGames = (
  games: PlayedGame[],
  compare: Compare,
  options?: ReadOptions,
) => Promise<ReadGame[]>;

/** 'practice' is the simulated player for people without an account */
export type Pupil = 'you' | 'practice';

/** What the coach writes down before the game */
export interface Note {
  pupil: Pupil;
  pattern: Pattern;
  /** What the coach expects */
  willSee: boolean;
  /** Two or three short sentences, the first one is the prediction */
  text: string;
  /** ISO 8601 */
  writtenAt: string;
}

export interface SealedNote {
  note: Note;
  /** Random, so that nobody can guess the note from the seal */
  secret: string;
  /** SHA-256 of the note and the secret, 64 digits from 0 to F */
  seal: string;
}

export interface NoteScore {
  right: number;
  wrong: number;
}

// ---------------------------------------------------------------- the board and the letter

export type View = '3d' | '2d';

/** open: the note lies there and can be read. hidden: written, but its words cannot be read. sealed: in the envelope. */
export type LetterState = 'hidden' | 'sealed' | 'open';
