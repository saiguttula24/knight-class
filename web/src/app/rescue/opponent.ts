import { describeMove } from '../../../../api/src/chess';
import {
  bestExchange,
  boardOf,
  other,
  play,
  squareOf,
  VALUE,
  type Board,
} from '../../../../api/src/chess/board';
import { purposes } from '../../../../api/src/chess/purpose';
import { toStep } from '../../../../api/src/chess/study';
import type { Evaluation, Score } from '../../../../api/src/contract';

/** How a person sees the board */
export interface Strength {
  /** So many half-moves they look ahead. The engine still counts every exchange to its end. */
  depth: number;
  /** In hundredths of a pawn: two moves that differ by less than this are about the same to them. */
  doubt: number;
  /** How often they move without a look at the answer, 0 to 1 */
  carelessness: number;
}

/**
 * Measured in games against themselves: a move costs 9.5, 7.5, 5, 4.5, 3.5, 3 and 2 points of the chance to win on average,
 * and 24, 20, 14, 11, 8, 6 and 2 of 100 moves lose two pawns or more. The last two are about as strong as Stockfish with the
 * same number for UCI_Elo, which begins at 1320 and is too strong for beginners.
 */
const LEVELS: [rating: number, Strength][] = [
  [200, { depth: 1, doubt: 260, carelessness: 1 }],
  [400, { depth: 1, doubt: 170, carelessness: 0.95 }],
  [700, { depth: 1, doubt: 85, carelessness: 0.6 }],
  [1000, { depth: 1, doubt: 65, carelessness: 0.4 }],
  [1300, { depth: 1, doubt: 46, carelessness: 0.12 }],
  [1600, { depth: 2, doubt: 40, carelessness: 0.05 }],
  [2000, { depth: 5, doubt: 28, carelessness: 0 }],
];
/** Beginners win pieces, but need fifty moves to give checkmate with them. Whoever is far ahead in a match plays like this. */
export const FINISHER: Strength = { depth: 8, doubt: 15, carelessness: 0 };
/** In hundredths of a pawn, until move 10. With every move after that, a little less is enough. */
const FAR_AHEAD = { first: 1200, less: 30, least: 300 };
/** In hundredths of a pawn: whoever does not look at the answer does not see that a move costs more than this. */
const UNSEEN = 80;
/** A checkmate is worth more than all pieces together, and a near one more than one far away. */
const MATE = 5000;
/** How often a person plays a move that does nothing in particular, instead of another one that looks about as good */
const ANYWAY = 0.25;
const ABOUT_AS_GOOD = 100;
/** Everybody has seen the first moves of a game before, and plays them twice as well. */
const KNOWN_MOVES = 5;

/** Between two levels, everything changes evenly. */
export function strengthOf(rating: number): Strength {
  const next = LEVELS.findIndex(([known]) => known > rating);
  const [low, weaker] = LEVELS[next < 0 ? LEVELS.length - 1 : Math.max(0, next - 1)];
  if (next <= 0) return weaker;
  const [high, stronger] = LEVELS[next];
  const between = (from: number, to: number) =>
    from + ((to - from) * (rating - low)) / (high - low);
  return {
    depth: weaker.depth,
    doubt: between(weaker.doubt, stronger.doubt),
    carelessness: between(weaker.carelessness, stronger.carelessness),
  };
}

/** One of the moves that look good to a person, and not always the same one. `seen` are the moves at the depth of this person. */
export function chooseMove(
  fen: string,
  seen: Evaluation[],
  strength: Strength,
  random: () => number = Math.random,
): Evaluation {
  const [, toMove, , , , number] = fen.split(' ');
  const isWhite = toMove === 'w';
  const help = Number(number) <= KNOWN_MOVES ? 0.5 : 1;
  const [doubt, carelessness] = [help * strength.doubt, help * strength.carelessness];
  const scores = seen.map(({ score }) => valueOf(score) * (isWhite ? 1 : -1));
  const best = Math.max(...scores);
  const board = boardOf(fen);
  const isCareless = random() < carelessness;
  // Nearly everybody looks at least at the square where a piece goes. Only beginners often forget that as well.
  const isBlind = isCareless && random() < carelessness ** 2;
  const gain = isBlind ? gainOf : tradeOf;
  let ideas = seen.map((move, index) => ({
    move,
    look: isCareless
      ? Math.max(scores[index], best - UNSEEN) + gain(board, move.line[0])
      : scores[index],
  }));
  for (;;) {
    const idea = pick(ideas, doubt, random);
    ideas = ideas.filter((other) => other !== idea && other.look > idea.look - ABOUT_AS_GOOD);
    const isTaken = ideas.length === 0 || hasReason(fen, idea.move.line[0], isCareless);
    if (isTaken || random() < ANYWAY) return idea.move;
  }
}

/** The game is won, and only needs an end. */
export function isFarAhead(fen: string, [best]: Evaluation[]): boolean {
  const [, toMove, , , , number] = fen.split(' ');
  const { first, less, least } = FAR_AHEAD;
  const enough = Math.max(least, first - less * Math.max(0, Number(number) - 10));
  return valueOf(best.score) * (toMove === 'w' ? 1 : -1) >= enough;
}

/** What looks better by `doubt` is picked e times as often. */
function pick<T extends { look: number }>(ideas: T[], doubt: number, random: () => number): T {
  const best = Math.max(...ideas.map(({ look }) => look));
  const chances = ideas.map(({ look }) => Math.exp((look - best) / doubt));
  let rest = random() * chances.reduce((sum, chance) => sum + chance, 0);
  return ideas.find((_, index) => (rest -= chances[index]) <= 0) ?? ideas[0];
}

/** It takes something, gives check, or is good for something else that a person can name. */
function hasReason(fen: string, uci: string, isCareless: boolean): boolean {
  const step = toStep(describeMove(fen, uci));
  if (step.captured || /[+#]$/.test(step.move.san)) return true;
  // Whoever does not look at the answer does not see what needs help either.
  const unseen = isCareless ? ['helps', 'stops-mate'] : [];
  return purposes(step, step.color).some(({ aim }) => !unseen.includes(aim));
}

/** What a move wins on its square if the opponent takes back, in hundredths of a pawn */
function tradeOf(board: Board, uci: string): number {
  const [from, to] = [squareOf(uci.slice(0, 2)), squareOf(uci.slice(2, 4))];
  const next = play(board, from, to);
  return gainOf(board, uci) - 100 * bestExchange(next, to, other(next[to]!.color));
}

/** What a move takes, in hundredths of a pawn */
function gainOf(board: Board, uci: string): number {
  const piece = board[squareOf(uci.slice(2, 4))];
  return piece ? 100 * VALUE[piece.kind] : 0;
}

function valueOf(score: Score): number {
  if ('cp' in score) return score.cp;
  return Math.sign(score.mate) * (MATE - 100 * Math.min(Math.abs(score.mate), 20));
}
