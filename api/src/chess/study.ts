import type { Color, Line, LineMove, Score } from '../contract';
import { Chess } from 'chess.js';
import { boardOf, canMove, checkers, fileOf, other, play, rankOf, squareOf, squaresOf, VALUE, type Board, type Kind, type Piece } from './board';
import { compare, isQuiet, points, whiteGain, type Trade } from './material';
import { nextMove } from './move-words';

/** A move with the boards before and after it */
interface Played {
  color: Color;
  from: number;
  to: number;
  piece: Piece;
  captured?: Kind;
  promotion?: Kind;
  before: Board;
  after: Board;
}

/** One move of a line, with its words */
export interface Step extends Played {
  move: LineMove;
}

export interface Study {
  /** The part of the line that is worth showing: until everything is settled */
  steps: Step[];
  /** The side that wins something in this line */
  winner?: Color;
  mate?: { by: Color; isShown: boolean; moves: number };
  /** What was taken, counted when nothing is in the air. Undefined if nobody wins anything. */
  trade?: Trade;
  /** Nothing was taken yet, but by the score this side is about to win something */
  open?: Color;
  /** This side is ahead by the count, but the engine does not believe that it wins anything */
  doubtful?: Color;
  /** So many moves of the line until the result is settled */
  settled: number;
}

const LONGEST = 12;
const SHORTEST = 3;
/** Enough of a line in which nothing is won */
const CALM = 5;
/** Nobody can promise a pawn many moves ahead */
const SURE_OF_A_PAWN = 6;
/** In the last moves of a long line the engine has looked at little, and what it wins there is a guess */
const SURE = 10;
/** So much more than the pieces on the board say, and something is about to happen */
const PROMISING = 1.5;
/** From this score on, in hundredths of a pawn, nobody doubts that the side that wins material is really winning */
const FAR_AHEAD = 500;

/** `earlier` are captures of the game right before the line, if the line starts in the middle of an exchange. */
export function studyLine(fen: string, uci: string[], score: Score, earlier: Step[] = []): Study {
  const line = playLine(boardOf(fen), uci.slice(0, LONGEST));
  const { shown, ...study } = judgeLine(line, score, earlier);
  // chess.js needs most of the time here, so it only plays the moves that are shown
  const chess = new Chess(fen);
  return { ...study, steps: line.slice(0, shown).map((played, index) => ({ ...played, move: nextMove(chess, uci[index] ?? '') })) };
}

/** What comes out of the line, and how many of its moves show that */
function judgeLine(line: Played[], score: Score, earlier: Step[]): Omit<Study, 'steps'> & { shown: number } {
  const all = line.length;
  const mate = findMate(line, score);
  if (mate) return { winner: mate.by, mate, settled: all, shown: all };
  if (isDraw(line[all - 1])) return { settled: 0, shown: all };

  const trades = line.map((_, index) => tradeOf(earlier, line.slice(0, index + 1)));
  const results = findResults(line, trades).filter((result) => isSure(line, result));
  const result = chooseResult(results, score);
  if (result && result.gain !== 0) {
    const shown = result.quiet.find((count) => count >= SHORTEST) ?? result.quiet[result.quiet.length - 1] ?? all;
    return { winner: result.gain > 0 ? 'white' : 'black', trade: trades[result.from - 1], settled: result.from, shown };
  }
  const quiet = results.flatMap((one) => one.quiet);
  const shown = quiet.find((count) => count >= CALM) ?? quiet[quiet.length - 1] ?? all;
  const lastGain = results[results.length - 1]?.gain ?? 0;
  return {
    open: shown === all ? whoIsAboutToWin(line[all - 1], score) : undefined,
    doubtful: result || lastGain === 0 ? undefined : lastGain > 0 ? 'white' : 'black',
    settled: 0, shown,
  };
}

function whoIsAboutToWin(last: Played | undefined, score: Score): Color | undefined {
  return last && surplus(last.after, score) * (last.color === 'white' ? 1 : -1) >= PROMISING ? last.color : undefined;
}

/** A part of the line in which the count stays the same whenever nothing is in the air */
interface Result {
  gain: number;
  /** So many moves of the line until it is reached */
  from: number;
  /** For so many moves it stays */
  length: number;
  quiet: number[];
  board: Board;
}

function findResults(line: Played[], trades: Trade[]): Result[] {
  const results: Result[] = [];
  for (const [index, { after, color }] of line.entries()) {
    const gain = whiteGain(trades[index] ?? tradeOf([], []));
    if (!isQuiet(after, other(color), gain)) continue;
    const last = results[results.length - 1];
    if (last?.gain === gain) last.quiet.push(index + 1);
    else results.push({ gain, from: index + 1, length: 0, quiet: [index + 1], board: after });
  }
  return results.map((result, index) => ({ ...result, length: (results[index + 1]?.from ?? line.length + 1) - result.from }));
}

/** A late result counts only if the side that loses never had a choice on the way: it answered a check or took something. */
function isSure(line: Played[], { from, gain }: Result): boolean {
  if (from <= SURE) return true;
  const loser: Color = gain > 0 ? 'black' : 'white';
  return gain !== 0 && line.slice(1, from).every((step) => step.color !== loser || step.captured || checkers(step.before, loser).length > 0);
}

/**
 * The result that fits the score best. A line can end in the middle of a longer fight, and its last moves are guesses,
 * so an early result that lasts counts more than a late one.
 */
function chooseResult(results: Result[], score: Score): Result | undefined {
  const cost = ({ board, from, length }: Result) => Math.abs(surplus(board, score)) + 0.15 * from - 0.1 * length;
  return results
    .filter(({ gain, from }) => Math.abs(gain) !== 1 || from <= SURE_OF_A_PAWN)
    .filter(({ gain, board }) => isBelieved(board, gain, score))
    .sort((a, b) => cost(a) - cost(b))[0];
}

/** The same study for a line that was described before. `winner` is who wins material in it. */
export function studyAgain({ moves, score, ideas }: Line, winner?: Color): Study {
  const steps = moves.map(toStep);
  const mate = findMate(steps, score);
  const count = whiteGain(tradeOf([], steps));
  return {
    steps, mate,
    winner: mate?.by ?? winner,
    open: !mate && !winner && ideas.length > 0 ? steps[steps.length - 1]?.color : undefined,
    doubtful: mate || winner || count === 0 ? undefined : count > 0 ? 'white' : 'black',
    trade: winner && tradeOf([], steps),
    settled: mate || winner ? steps.length : 0,
  };
}

export const toStep = (move: LineMove): Step => ({ ...playOn(boardOf(move.before), move.uci), move });

function playLine(start: Board, uci: string[]): Played[] {
  const line: Played[] = [];
  for (const move of uci) line.push(playOn(line[line.length - 1]?.after ?? start, move));
  return line;
}

function playOn(before: Board, uci: string): Played {
  const [from, to] = [squareOf(uci.slice(0, 2)), squareOf(uci.slice(2, 4))];
  const piece = before[from];
  if (!piece) throw new Error(`There is no piece for the move ${uci}.`);
  const after = [...play(before, from, to)];
  const promotion = uci.length > 4 ? uci.charAt(4) as Kind : undefined;
  if (promotion) after[to] = { kind: promotion, color: piece.color };

  const isEnPassant = piece.kind === 'p' && fileOf(from) !== fileOf(to) && !before[to];
  if (isEnPassant) after[8 * rankOf(from) + fileOf(to)] = undefined;

  const isCastling = piece.kind === 'k' && Math.abs(to - from) === 2;
  if (isCastling) {
    const corner = to > from ? from + 3 : from - 4;
    after[(from + to) / 2] = before[corner];
    after[corner] = undefined;
  }
  return { color: piece.color, from, to, piece, promotion, before, after, captured: isEnPassant ? 'p' : before[to]?.kind };
}

function findMate(line: Played[], score: Score): Study['mate'] {
  const last = line[line.length - 1];
  if (!('mate' in score) || score.mate === 0) return undefined;
  const isShown = !!last && checkers(last.after, other(last.color)).length > 0 && !canMove(last.after, other(last.color));
  if (!isShown) return { by: score.mate > 0 ? 'white' : 'black', isShown, moves: Math.abs(score.mate) };
  return { by: last.color, isShown, moves: line.filter((step) => step.color === last.color).length };
}

/** Stalemate, or not enough pieces for a checkmate */
function isDraw(last: Played | undefined): boolean {
  if (!last) return false;
  const pieces = last.after.filter((piece) => piece && piece.kind !== 'k');
  const isStalemate = !canMove(last.after, other(last.color)) && checkers(last.after, other(last.color)).length === 0;
  return isStalemate || pieces.length === 0 || (pieces.length === 1 && 'nb'.includes(pieces[0]?.kind ?? ''));
}

interface Capture {
  color: Color;
  kind: Kind;
  on: number;
  isInLine: boolean;
}

/** Counts captures and new pieces. A promoted piece that is taken again only cost a pawn. */
function tradeOf(earlier: Played[], line: Played[]): Trade {
  const captures: Capture[] = [];
  const promoted = new Map<number, Piece>();
  let open: Capture | undefined;
  for (const [index, step] of [...earlier, ...line].entries()) {
    const kind = step.captured && (promoted.has(step.to) ? 'p' : step.captured);
    // Taking back the same value on the same square is a trade. Nobody has won the piece that was taken first.
    const isTakenBack = kind && open?.on === step.to && VALUE[open.kind] === VALUE[kind];
    if (isTakenBack) captures.pop();
    open = kind && !isTakenBack ? { color: step.color, kind, on: step.to, isInLine: index >= earlier.length } : undefined;
    if (open) captures.push(open);
    promoted.delete(step.to);
    const moved = promoted.get(step.from);
    promoted.delete(step.from);
    if (step.promotion) promoted.set(step.to, { kind: step.promotion, color: step.color });
    else if (moved) promoted.set(step.to, moved);
  }
  const fresh = (color: Color) => [...promoted.values()].filter((piece) => piece.color === color).map((piece) => piece.kind);
  const taken = (color: Color, where: 'anywhere' | 'in the line' = 'anywhere') =>
    captures.filter((one) => one.color === color && (one.isInLine || where === 'anywhere')).map((one) => one.kind);
  const rest = compare(taken('white'), taken('black'));
  return {
    white: firstTaken(rest.white, [...taken('white', 'in the line'), ...taken('white')]),
    black: firstTaken(rest.black, [...taken('black', 'in the line'), ...taken('black')]),
    promoted: { white: fresh('white'), black: fresh('black') },
  };
}

function firstTaken(won: Kind[], taken: Kind[]): Kind[] {
  const isMinor = (kind: Kind) => kind === 'n' || kind === 'b';
  const minors = taken.filter(isMinor).slice(0, won.filter(isMinor).length);
  return [...won.filter((kind) => !isMinor(kind)), ...minors];
}

/** A win of material that the engine does not believe in is no win. With a big lead, its score grows more slowly than the count. */
function isBelieved(board: Board, gain: number, score: Score): boolean {
  if (gain === 0) return Math.abs(surplus(board, score)) < 2.5;
  const winner = Math.sign(gain);
  const doubt = Math.min(2.5, Math.max(1, Math.abs(gain) * 0.75));
  return winner * surplus(board, score) > -doubt || ('cp' in score && winner * score.cp >= FAR_AHEAD);
}

/** How much better for White the engine finds the position than the pieces on the board say, in pawns */
function surplus(board: Board, score: Score): number {
  if ('mate' in score) return 0;
  const material = (color: Color) => points(squaresOf(board, color).map((square) => board[square]?.kind ?? 'k').filter((kind) => kind !== 'k'));
  return score.cp / 100 - (material('white') - material('black'));
}
