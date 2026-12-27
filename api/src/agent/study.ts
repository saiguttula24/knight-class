import { Chess, type Move } from 'chess.js';
import type { Color, Evaluation, Game, Line, MomentFacts } from '../contract';
import { chanceToWin, describeLine, findFacts, judge, readMove, withHindsight } from '../chess';
import { bestExchange, boardOf, squareOf, VALUE, type Kind } from '../chess/board';
import { standing, wasStanding } from '../chess/lesson/phrases';
import { purposes } from '../chess/purpose';
import { toStep } from '../chess/study';
import { PIECE } from '../chess/words';
import type { Engine } from '../engine';
import { findNeeds } from './needs';
import { writeMove, type Seen } from './scene';

// Asks the engine, and puts its answers into words for the AI.

const DEPTH = 16;
const DEEPER = [18, 20, 22];
/** In points of the chance to win. The best move of the engine should not lose this much. */
const SURPRISE = 4;
/** In half-moves */
const SOON = 12;
const QUICK = 12;
/** A move that somebody tries only needs an answer, not the best line. */
const TRY_DEPTH = 14;
/** More of a line only confuses a pupil, and the AI as well. */
const MOST_MOVES = 6;
const FIRST_MOVES = 4;

/** A short search overlooks some sacrifices. If the game ends in checkmate soon after the move, its own moves show the truth. */
async function learnFromGame(game: Game, ply: number, known: Evaluation, engine: Engine, signal?: AbortSignal): Promise<Evaluation> {
  const { moves } = game;
  if (!moves[moves.length - 1]!.san.endsWith('#') || moves.length - ply > SOON) return known;
  const seen: Evaluation[] = [];
  seen[ply] = known;
  for (const { ply: later, after } of moves.slice(ply)) seen[later] = await engine.evaluate(after, { depth: QUICK, signal });
  return withHindsight(game, seen)[ply] ?? known;
}

/** What the engine knows about one move of the game */
export async function studyMove(game: Game, ply: number, engine: Engine, signal?: AbortSignal): Promise<MomentFacts | undefined> {
  const move = game.moves[ply - 1];
  if (!move) return undefined;
  const played = await learnFromGame(game, ply, await engine.evaluate(move.after, { depth: DEPTH, signal }), engine, signal);
  let better = await engine.evaluate(move.before, { depth: DEPTH, signal });
  // The engine would have fallen for the same move. Looking deeper, it finds what is better.
  for (const depth of DEEPER) {
    if (better.line[0] !== move.uci || chanceToWin(better.score, move.color) - chanceToWin(played.score, move.color) < SURPRISE) break;
    better = await engine.evaluate(move.before, { depth, signal });
  }
  const [chanceBefore, chanceAfter] = [better, played].map(({ score }) => chanceToWin(score, move.color)) as [number, number];
  return findFacts(game, { ply, mark: judge(better, played, move.color) ?? '?!', chanceBefore, chanceAfter }, played, better);
}

export const getLoss = ({ chanceBefore, chanceAfter }: MomentFacts) => chanceBefore - chanceAfter;

/** Positions around a moment that a question can be about: before the move, after it, and after the better one */
const getStarts = ({ move, played, better }: MomentFacts) => [...new Set([move.before, played.moves[0]?.after, better.moves[0]?.after].filter((fen) => fen !== undefined))];

/** 'Nxe5 Qxe5' are two moves after each other, 'knight takes e5' is one move in several words. */
function readMoves(fen: string, text: string): string[] | undefined {
  const chess = new Chess(fen), moves: string[] = [];
  for (const word of text.replace(/\d+\s*(?:\.+|…)/g, ' ').split(/[\s,]+/).filter(Boolean)) {
    const uci = readMove(chess.fen(), word);
    if (!uci) break;
    chess.move(uci);
    moves.push(uci);
    if (moves.length === MOST_MOVES) break;
  }
  const whole = moves.length > 0 ? undefined : readMove(fen, text);
  return whole ? [whole] : moves.length > 0 ? moves : undefined;
}

/** Tries that nobody has to see twice: the move of the game, the better move, and what was tried before */
const isKnown = ({ facts, tried }: Seen, fen: string, moves: string[]) =>
  [facts.played, facts.better, ...tried].some((line) => line.moves[0]?.before === fen && moves.every((uci, index) => line.moves[index]?.uci === uci));

export interface TryOptions {
  engine: Engine;
  onTry: (name: string) => void;
  /** What the AI should read about the line */
  describe: (line: Line, facts: MomentFacts) => string;
  signal?: AbortSignal;
}

/** Plays a move, or several after each other, and lets the engine answer. Keeps the line, and returns what the AI should read. */
export async function tryMoves(moment: Seen, text: string, { engine, onTry, describe, signal }: TryOptions): Promise<string> {
  const { facts } = moment;
  for (const fen of getStarts(facts)) {
    const moves = readMoves(fen, text);
    if (!moves) continue;
    if (isKnown(moment, fen, moves)) return `You know what happens after ${text}, see above.`;
    const chess = new Chess(fen), names = moves.map((move) => chess.move(move).san);
    onTry([writeMove({ before: fen, san: names[0]!, color: fen.split(' ')[1] === 'w' ? 'white' : 'black' }), ...names.slice(1)].join(' '));
    const answer = await engine.evaluate(chess.fen(), { depth: TRY_DEPTH, signal }), line = describeLine(fen, [...moves, ...answer.line], 'tried', answer.score, facts.move.color);
    moment.tried.push(line);
    return describe(line, facts);
  }
  return `${text || 'This'} is not possible here.`;
}

export const MOST_SHOWN = 2;
/** The website counts a move of the pupil as right if it is this close to the best one. */
export const AS_GOOD = 5;

/** The tries that teach something: a pupil would think of the move, it is not as good as the best one, and it is clear what comes out of it. */
export function pickInstructive({ facts, tried }: Seen): Line[] {
  return tried.filter((line) => {
    const [first] = line.moves;
    if (!first || first.before !== facts.move.before || facts.better.chance - line.chance <= AS_GOOD) return false;
    const isTempting = /[x+#]/.test(first.san) || purposes(toStep(first), facts.move.color).some(({ aim }) => aim === 'attacks');
    return isTempting && (!!line.material || 'mate' in line.score);
  }).slice(0, MOST_SHOWN);
}

const worth = (piece?: string) => (piece ? VALUE[piece as Kind] : 0);
const PIECES = 'pawn|knight|bishop|rook|queen|king';
const KINDS = Object.fromEntries(Object.entries(PIECE).map(([kind, name]) => [name, kind]));

/**
 * The move that a question names: 'Why not Nxb2?', 'Why not take the pawn on b2?', 'The pawn on b2 was free. Why not take it?'.
 * If several are possible, the move of the game or the better one is meant, otherwise undefined.
 */
export function readAskedMove(question: string, facts: MomentFacts): string | undefined {
  const text = question.toLowerCase(), [written] = /\b[KQRBN][a-h]?[1-8]?x?[a-h][1-8]\b|\b[a-h]x[a-h][1-8]\b|\bO-O(?:-O)?\b/.exec(question) ?? [];
  const [, taken, on] = new RegExp(`\\b(?:tak(?:e|es|ing)|took|taken|captur(?:e|es|ing)|grab)\\b[^,.?]*?\\b(${PIECES})\\b(?: (?:on|at) ([a-h][1-8]))?`).exec(text) ?? [];
  const [, before, there] = new RegExp(`\\b(${PIECES}) (?:on|at) ([a-h][1-8])\\b.*\\b(?:take|capture|grab) (?:it|that)\\b`).exec(text) ?? [];
  const [, mover, target] = new RegExp(`\\b(${PIECES})\\b(?: [a-z]+){0,2} (?:to|on|takes?) ([a-h][1-8])`).exec(text) ?? [], victim = before ?? taken, square = there ?? on;
  for (const fen of getStarts(facts)) {
    const moves = new Chess(fen).moves({ verbose: true });
    if (written) {
      const uci = readMove(fen, written);
      if (uci) return moves.find(({ lan }) => lan === uci)?.san;
      continue;
    }
    const meant = moves.filter(({ piece, captured, to }) => (victim ? captured === KINDS[victim] && (!square || to === square) : piece === KINDS[mover ?? ''] && to === target)).map(({ san }) => san);
    if (meant.length > 0) return meant.length === 1 ? meant[0] : [facts.played, facts.better].map(({ moves: [first] }) => first?.san).find((san) => san && meant.includes(san));
  }
  return undefined;
}

/** Whether a move only gives away a rook or a queen. No pupil has to be told. */
const isSilly = ({ after, to, color, captured }: Move) => bestExchange(boardOf(after), squareOf(to), color === 'w' ? 'black' : 'white') - worth(captured) >= VALUE.r - 1;

/** Moves that catch the eye of a pupil: captures first, the biggest piece at the top, then checks */
export function findTempting({ move, better }: MomentFacts): string[] {
  const known = [move.uci, better.moves[0]?.uci];
  return new Chess(move.before).moves({ verbose: true })
    .filter((option) => !known.includes(option.lan) && (option.captured || /[+#]$/.test(option.san)) && !isSilly(option))
    .sort((a, b) => worth(b.captured) - worth(a.captured))
    .slice(0, 4).map(({ san }) => san);
}

// ------------------------------------------------------------------- words

/** 'Before h3 the game was about equal. Now Black is a little better.' No numbers: what the AI does not see, it cannot repeat. */
export function describeStanding({ move: { san, color }, chanceBefore, chanceAfter }: MomentFacts): string {
  const now = standing(chanceAfter, color);
  return now === standing(chanceBefore, color) ? `After ${san} ${now.replace(/ (are|is) /, ' $1 still ')}.` : `Before ${san} ${wasStanding(chanceBefore, color)}. Now ${now}.`;
}

const describeMoves = ({ moves }: Line, most: number) => moves.slice(0, most).map((move) => `${writeMove(move)} (${move.text.replace(/\.$/, '')})`).join(', ');
export const describeResult = ({ material, score }: Line) => material ?? ('mate' in score ? 'It ends in checkmate.' : 'Nobody wins anything.');

/** The lines of the engine and what the code knows about them. A checkmate is shown to the end. */
export function describeMoment({ facts, last }: Seen, index = 0): string {
  const { move, balance, dangers, played, better } = facts, side: Color = move.color, { notes } = findNeeds(facts, index);
  const describe = (line: Line) => `${describeMoves(line, 'mate' in line.score ? MOST_MOVES : FIRST_MOVES)}. ${describeResult(line)}`;
  return [
    `The pupil ("you") is ${side === 'white' ? 'White' : 'Black'}. ${last ? `The other side has just played ${writeMove(last)}. ${last.text} ` : ''}${balance}${dangers.length > 0 ? ` ${dangers.join(' ')}` : ''}`,
    `PLAYED: ${describe(played)}`,
    ...(better.moves[0]?.uci === move.uci ? ['This was the best move.'] : [`MISTAKE: ${notes.problem}`, `BETTER: ${describe(better)}`, `REASON: ${notes.better}`]),
    describeStanding(facts),
  ].join('\n');
}

/** For the lesson: what the question should be about, and moves to try */
export function describeTask({ facts }: Seen, index: number): string {
  const tempting = findTempting(facts);
  return [`ASK ABOUT: ${findNeeds(facts, index).notes.hint}`, ...(tempting.length > 0 ? [`Other captures and checks: ${tempting.join(', ')}.`] : [])].join('\n');
}

/** For the lesson: the website shows the line, so the AI only needs the result. */
export const describeOutcome = (line: Line) => `${writeMove(line.moves[0]!)}: ${describeResult(line)}`;

/** For a question, which may be about this move */
export function describeTry(line: Line, { move, better }: MomentFacts): string {
  const loss = better.chance - line.chance, [best] = better.moves, ideas = line.ideas.filter(({ idea }) => idea !== 'check' && idea !== 'wins-material').map(({ text }) => text);
  const told = [`${describeMoves(line, MOST_MOVES)}.`, ...ideas, describeResult(line)].join(' '), then = `Then ${standing(line.chance, move.color)}.`;
  // A move of the other side cannot be compared with the best one.
  if (line.moves[0]?.before !== best?.before) return `${told} ${then}`;
  const verdict = loss <= 5 ? 'It works as well as' : loss <= 12 ? 'It is a little weaker than' : 'It is clearly worse than';
  return `${told} ${verdict} ${best?.san ?? 'the best move'}. ${then}`;
}
