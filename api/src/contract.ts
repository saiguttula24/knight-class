// What the API and the website share, and what the parts of the API expect from each other.

export type Color = 'white' | 'black';

/** One half-move of a game that was read and replayed, so every move is legal. */
export interface GameMove {
  /** 1 for White's first move, 2 for Black's first move */
  ply: number;
  color: Color;
  /** 'Nxe5+' */
  san: string;
  /** 'f3e5', with a promotion 'e7e8q' */
  uci: string;
  /** The position before the move */
  before: string;
  /** The position after the move */
  after: string;
}

export interface Game {
  /** Only what is safe to show: letters, digits and simple punctuation, short */
  white?: string;
  black?: string;
  event?: string;
  year?: string;
  result?: '1-0' | '0-1' | '1/2-1/2';
  moves: GameMove[];
}

/** From White's side. Either centipawns or a forced mate: 3 means White mates in 3 moves, -2 means Black mates in 2. */
export type Score = { cp: number } | { mate: number };

/** What the engine says about one position. */
export interface Evaluation {
  score: Score;
  /** Best play for both sides, best move first, as UCI moves. Empty if the game is over. */
  line: string[];
  depth: number;
}

/** '?!' inaccuracy, '?' mistake, '??' blunder */
export type Mark = '?!' | '?' | '??';

/** A move that lost something, chosen for the lesson. */
export interface Moment {
  ply: number;
  mark: Mark;
  /** Chance to win for the side that moved, 0 to 100, before and after the move */
  chanceBefore: number;
  chanceAfter: number;
}

/** What the code can prove about a line of moves. Only these ideas may be named in a lesson. */
export type Idea =
  | 'mate' | 'back-rank' | 'fork' | 'pin' | 'skewer' | 'discovered-attack' | 'double-check'
  | 'hanging-piece' | 'trapped-piece' | 'removes-defender' | 'promotion' | 'check' | 'wins-material';

/** One move of a line in words. The code writes this, so it is always true. */
export interface LineMove {
  san: string;
  uci: string;
  color: Color;
  /** 'The knight takes the pawn on e5 with check.' */
  text: string;
  before: string;
  after: string;
}

/** A line of moves that starts at a moment, and what comes out of it. */
export interface Line {
  /** played: the move of the game and the best answer. better: what the engine would play. tried: the agent or a visitor asked about it. */
  kind: 'played' | 'better' | 'tried';
  moves: LineMove[];
  score: Score;
  /** Chance to win for the side whose lesson it is, 0 to 100 */
  chance: number;
  ideas: { idea: Idea; text: string }[];
  /** 'White wins a knight for a pawn.' Undefined if nobody wins anything. */
  material?: string;
}

/** Everything the code knows about a moment. The agent explains it, the website draws it. */
export interface MomentFacts extends Moment {
  move: GameMove;
  /** Who has more material before the move: 'Black is a pawn ahead.' */
  balance: string;
  played: Line;
  better: Line;
  /** Pieces of the side to move that are in danger before the move, and pieces it could win: 'Your bishop on c4 is attacked by the pawn on d5.' */
  dangers: string[];
}

/** The coach's words about one moment. Paragraphs are plain text. Moves in them are written as SAN and can be clicked. */
export interface Explanation {
  ply: number;
  /** 'The queen leaves the back row alone', at most 60 characters */
  title: string;
  /** Asked before the answer is shown: 'What is Black threatening here?' It must not give the move away. */
  hint: string;
  /** Why the move of the game was a problem */
  problem: string;
  /** What the better move does */
  better: string;
  /** Something to remember for the next game */
  remember: string;
  /** Lines that the agent looked at with the engine, for example the obvious move that does not work */
  tried: Line[];
  /** coach: written by the AI and checked. engine: written by the code, because no AI text passed the check or no AI was asked. */
  by: 'coach' | 'engine';
}

export interface Lesson {
  id: string;
  createdAt: string;
  /** Whose mistakes these are */
  side: Color;
  moments: { facts: MomentFacts; explanation: Explanation }[];
  /** Two or three sentences to the pupil about these moments */
  summary: string;
  /** What to practice, one short sentence */
  practice: string;
  /** What the agent did, in plain English */
  steps: string[];
  /** Sentences the check threw out, with the reason */
  removed: { text: string; reason: string }[];
  /** Empty if the code wrote everything */
  model: string;
}

/** An answer to a question about one moment */
export interface Answer {
  question: string;
  text: string;
  tried: Line[];
  steps: string[];
  model: string;
}

// ---------------------------------------------------------------- requests

/** POST /api/lessons. The server replays the moves and asks its own engine, so it does not have to trust the browser. */
export interface LessonRequest {
  /** UCI moves from the starting position, at most 300 */
  moves: string[];
  side: Color;
  /** One to three plies: the turning point of a king, or what the browser chose with pickMoments for a whole game */
  plies: number[];
}

/** POST /api/questions */
export interface QuestionRequest {
  moves: string[];
  side: Color;
  ply: number;
  /** At most 200 characters */
  question: string;
}

/** Both answer with one of these per line (NDJSON). */
export type CoachEvent =
  | { type: 'step'; text: string }
  /** Sent as soon as the engine is done, before the AI starts: the page can show the facts right away */
  | { type: 'facts'; moments: MomentFacts[] }
  | { type: 'lesson'; lesson: Lesson; left: number }
  | { type: 'answer'; answer: Answer; left: number }
  | { type: 'limit' | 'used-up' | 'error'; text: string };

/** GET /api/status */
export interface Status {
  /** Whether live lessons are possible right now */
  available: boolean;
  /** Lessons and questions this visitor has left today */
  left: { lessons: number; questions: number };
}

/** Games that come with a saved lesson, so nobody has to wait or use up the free amount. They are files in api/src/recorded, and the website brings them along: they work without the API. */
export interface Example {
  id: string;
  title: string;
  /** One sentence: who, where, why it is worth a look */
  about: string;
  side: Color;
  pgn: string;
}

export interface ExampleWithLesson extends Example {
  /** One evaluation for every position, from the starting position to the last one */
  evaluations: Evaluation[];
  lesson: Lesson;
}
