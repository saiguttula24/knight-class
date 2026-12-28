import { Chess } from 'chess.js';
import type { PlayedGame } from '../games/game';
import type {
  Chance,
  Habit,
  Pattern,
  Pupil,
  ReadGame,
  Reply,
  SealedNote,
  Start,
  Thought,
} from './contract';

/** So many moves the pupil makes at most. If no chance has come by then, the note does not count. */
export const MOST_MOVES = 14;

const ENOUGH_CHANCES = 10;

/** What the next game is about */
export type Goal = Pattern;

/** What the coach knows about the pupil. It stays the same from game to game. */
export interface Report {
  pupil: Pupil;
  /** So many games were read */
  games: number;
  habits: Habit[];
}

export interface Move {
  by: 'pupil' | 'opponent';
  uci: string;
  san: string;
  /** The position after the move */
  fen: string;
}

/** A game against the opponent that teaches */
export interface Game {
  report: Report;
  sealed: SealedNote;
  start: Start;
  moves: Move[];
  thoughts: Thought[];
}

export interface Reading {
  step: 'reading';
  pupil: Pupil;
  games: PlayedGame[];
  read: ReadGame[];
  /** Missing until all games are read */
  result?: { habits: Habit[]; goal: Goal };
}
export interface Written {
  step: 'written';
  report: Report;
  sealed: SealedNote;
  /** Known already, so that the pictures of the board can come while the letter gets its seal */
  start: Start;
}
export interface Playing extends Game {
  step: 'playing';
  /** It is on the board, and nothing on the page may tell. */
  chance?: Chance;
}
export interface LookAgain extends Game {
  step: 'look-again';
  chance: Chance;
  /** 1: the first hint, 2: the second one as well, 3: the move itself */
  help: 0 | 1 | 2 | 3;
  /** A move that the coach is thinking about */
  tried?: Move;
  /** What the coach said about the last try */
  remark?: string;
}
interface Found extends Game {
  chance: Chance;
  /** True only for the first try. That is what the note is about. */
  wasSeen: boolean;
  /** What the coach says about another move with the same idea. Then the drawing of the chance does not fit. */
  remark?: string;
}
export interface Seen extends Found {
  step: 'seen';
}
export interface Opened extends Found {
  step: 'opened';
}
export interface Explained extends Game {
  step: 'explained';
  chance?: Chance;
  remark?: string;
  /** The move that is on the board */
  index: number;
}
export interface NoChance extends Game {
  step: 'no-chance';
}

export type InGame = Playing | LookAgain | Seen | Opened | Explained | NoChance;
/** Every step knows what it needs, and nothing else. */
export type Course = { step: 'start' } | Reading | Written | InGame;

// ---------------------------------------------------------------- before the game

export const startReading = (pupil: Pupil, games: PlayedGame[]): Reading => ({
  step: 'reading',
  pupil,
  games,
  read: [],
});

export const addGame = (course: Reading, game: ReadGame): Reading => ({
  ...course,
  read: [...course.read, game],
});

/** With so many chances the coach knows enough. The few games of the practice player are always read to the end. */
export const hasEnough = ({ pupil, read }: Reading): boolean =>
  pupil === 'you' && read.reduce((sum, { chances }) => sum + chances.length, 0) >= ENOUGH_CHANCES;

export const finishReading = (course: Reading, habits: Habit[], goal: Goal): Reading => ({
  ...course,
  result: { habits, goal },
});

export const write = (report: Report, sealed: SealedNote, start: Start): Written => ({
  step: 'written',
  report,
  sealed,
  start,
});

// ---------------------------------------------------------------- the game

export const beginGame = (course: Written): Playing => ({
  ...course,
  step: 'playing',
  moves: [],
  thoughts: [],
});

export function movePupil(course: Playing, uci: string): Playing {
  return { ...course, moves: [...course.moves, playOn(course, 'pupil', uci)] };
}

/** The pupil has found another strong move, so the game goes on. */
export const goOn = ({ chance: _, ...course }: Playing): Playing => course;

export function answer(course: Playing, { uci, thought, chance }: Reply): Playing | NoChance {
  const moves = [...course.moves, playOn(course, 'opponent', uci)];
  const next = { ...course, moves, thoughts: [...course.thoughts, thought], chance };
  if (chance) return next;
  const isOver = isEnd(positionOf(next)) || movesOfPupil(next) >= MOST_MOVES;
  return isOver ? giveUp(next) : next;
}

export const giveUp = ({ chance: _, ...course }: Playing): NoChance => ({
  ...course,
  step: 'no-chance',
});

/** The piece goes back, and the pupil looks once more. */
export const putBack = (course: Playing, chance: Chance): LookAgain => ({
  ...course,
  step: 'look-again',
  chance,
  moves: course.moves.slice(0, -1),
  help: 0,
});

export const tryMove = (course: LookAgain, uci: string): LookAgain => ({
  ...course,
  tried: playOn(course, 'pupil', uci),
});

export const refuse = (course: LookAgain, remark: string): LookAgain => ({
  ...course,
  tried: undefined,
  remark,
});

export const helpMore = (course: LookAgain): LookAgain => ({
  ...course,
  help: Math.min(3, course.help + 1) as LookAgain['help'],
  remark: undefined,
});

/** The pupil has played the chance, or another move with the same idea. The first try decides who was right. */
export function see(course: Playing | LookAgain, chance: Chance, remark?: string): Seen {
  const { report, sealed, start, thoughts } = course;
  const isFirstTry = course.step === 'playing';
  const moves = isFirstTry || !course.tried ? course.moves : [...course.moves, course.tried];
  const isAnother = moves.at(-1)?.uci !== chance.uci;
  return {
    step: 'seen',
    report,
    sealed,
    start,
    moves,
    thoughts,
    chance,
    wasSeen: isFirstTry,
    remark: isAnother ? remark : undefined,
  };
}

// ---------------------------------------------------------------- after the game

export const open = (course: Seen): Opened => ({ ...course, step: 'opened' });

export const isRight = ({ sealed, wasSeen }: Opened): boolean => sealed.note.willSee === wasSeen;

export const explain = (course: Opened | NoChance): Explained => ({
  ...course,
  step: 'explained',
  index: 0,
});

/** One picture of the explanation: a move of the opponent with its thought, and at the end the chance */
export interface Picture {
  move: Move;
  /** The answer of the opponent belongs to this move of the pupil. */
  before?: Move;
  thought?: Thought;
}

export function picturesOf({ moves, thoughts, chance }: Explained): Picture[] {
  const pictures: Picture[] = [];
  moves.forEach((move, at) => {
    if (move.by === 'opponent')
      pictures.push({ move, before: moves[at - 1], thought: thoughts[pictures.length] });
  });
  const last = moves.at(-1);
  return chance && last?.by === 'pupil' ? [...pictures, { move: last }] : pictures;
}

export function walk(course: Explained, by: number): Explained {
  const last = picturesOf(course).length - 1;
  return { ...course, index: Math.max(0, Math.min(last, course.index + by)) };
}

// ---------------------------------------------------------------- the board

export function positionOf(course: InGame): string {
  if (course.step === 'look-again' && course.tried) return course.tried.fen;
  if (course.step === 'explained')
    return picturesOf(course)[course.index]?.move.fen ?? course.start.fen;
  return course.moves.at(-1)?.fen ?? course.start.fen;
}

export const isPupilToMove = (course: InGame): boolean =>
  (course.step === 'playing' || (course.step === 'look-again' && !course.tried)) &&
  positionOf(course).split(' ')[1] === 'w';

export const movesOfPupil = ({ moves }: Game): number =>
  moves.filter(({ by }) => by === 'pupil').length;

export const isEnd = (fen: string): boolean => new Chess(fen).isGameOver();

function playOn(course: InGame, by: Move['by'], uci: string): Move {
  const chess = new Chess(positionOf(course));
  const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  return { by, uci: move.lan, san: move.san, fen: move.after };
}
