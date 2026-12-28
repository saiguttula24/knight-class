import { findFacts, fromMoves, judge } from '../../src/chess';
import { VALUE, bestExchange, other, squaresOf } from '../../src/chess/board';
import { topicOf, viewOf, type View } from '../../src/chess/lesson/topic';
import type { Idea } from '../../src/contract';
import type { Find, MadeGame } from './search';

/** A reason to like a king, or not to like it. The points are a matter of taste. */
type Reason = [points: number, text: string];

export interface Beauty {
  points: number;
  reasons: string[];
}

const IDEAS: Partial<Record<Idea, number>> = {
  'double-check': 36, 'discovered-attack': 34, 'skewer': 30, 'trapped-piece': 30, 'pin': 28, 'removes-defender': 28,
  'fork': 26, 'promotion': 24, 'back-rank': 24, 'hanging-piece': 6,
};
/** For a checkmate in one, two, three and more moves */
const MATES = [30, 46, 46, 38, 28];

/** How much fun a king could be, as far as a computer can say. A person has the last word. */
export function beautyOf(game: MadeGame, find: Find): Beauty {
  const played = fromMoves([...game.moves.slice(0, find.ply - 2), find.gift, find.slip]);
  const side = played.moves.at(-1)!.color;
  const mark = judge(find.best, find.answer, side) ?? '?';
  const facts = findFacts(played, { ply: find.ply, mark, chanceBefore: find.before, chanceAfter: find.after }, find.answer, find.best);
  const view = viewOf(facts);
  const reasons = [...winOf(view, played.moves.at(-2)!.san), ...slipOf(view, find), ...boardOf(view), ...wordsOf(view)];
  if (find.good === 1) reasons.push([8, 'only move']);
  if (find.before >= 90) reasons.push([6, 'clearly won']);
  if (find.ply > 90) reasons.push([-4, 'long game']);
  return { points: reasons.reduce((sum, [points]) => sum + points, 0), reasons: reasons.map(([points, text]) => `${text} ${points}`) };
}

/** What the best move does */
function winOf({ best, better, me, enemy, facts }: View, last: string): Reason[] {
  const reasons: Reason[] = [];
  const mate = better.mateBy === me ? Math.min(MATES.length, better.study.mate?.moves ?? MATES.length) : 0;
  if (mate) reasons.push([MATES[mate - 1], `mate in ${mate}`]);

  const valueOf = (idea: Idea) => IDEAS[idea] ?? 0;
  const [idea] = better.ideas.filter((found) => valueOf(found.idea) > 0).sort((one, two) => valueOf(two.idea) - valueOf(one.idea));
  if (idea) reasons.push([Math.round(valueOf(idea.idea) / (idea.at > 0 ? 1.6 : 1) / (mate ? 2 : 1)), idea.idea]);
  if (!best) return reasons;

  const given = bestExchange(best.after, best.to, enemy) - (best.captured ? VALUE[best.captured] : 0);
  const isSacrifice = given >= 2;
  if (isSacrifice) reasons.push([best.piece.kind === 'q' ? 30 : 20, 'gives something up']);
  if (!best.captured && !/[+#]/.test(best.move.san)) reasons.push([12, 'quiet move']);
  const takesBack = best.captured && last.includes('x') && last.replace(/[+#]/, '').endsWith(facts.better.moves[0].uci.slice(2, 4));
  if (takesBack) reasons.push([isSacrifice ? -5 : -22, 'takes back']);
  const onlyTakes = best.captured && !isSacrifice && !mate && better.ideas.every((found) => found.idea === 'hanging-piece' || !valueOf(found.idea));
  if (onlyTakes) reasons.push([-10, 'only takes']);
  return reasons;
}

/** How natural the slip is, and how much it costs */
function slipOf({ move, played, enemy }: View, { after, ranks }: Find): Reason[] {
  const reasons: Reason[] = [];
  if (move?.captured) reasons.push([VALUE[move.captured] > 3 ? 18 : 12, 'slip takes something']);
  else if (move?.move.san.endsWith('+')) reasons.push([10, 'slip gives check']);
  if (ranks.slip < 3) reasons.push([ranks.slip === 0 ? 8 : 4, 'slip comes to mind']);
  if (after <= 40) reasons.push([after <= 10 ? 20 : after <= 25 ? 15 : 8, 'loses the game']);
  if (played.mateBy === enemy) reasons.push([10, 'slip is answered with mate']);
  else if (played.ideas.some(({ idea }) => (IDEAS[idea] ?? 0) > 20)) reasons.push([8, 'slip is answered with a trick']);
  return reasons;
}

function boardOf({ board }: View): Reason[] {
  const kinds = (['white', 'black'] as const).map((color) => squaresOf(board, color).map((square) => board[square]!.kind));
  const count = kinds.flat().length;
  const hasOnlyPawns = kinds.some((side) => side.every((kind) => kind === 'p' || kind === 'k'));
  return [
    ...(count > 28 ? [[-14, 'crowded'] as Reason] : count <= 22 ? [[5, 'clear board'] as Reason] : []),
    ...(hasOnlyPawns ? [[-14, 'only pawns'] as Reason] : []),
  ];
}

function wordsOf(view: View): Reason[] {
  const topic = topicOf(view);
  if (topic === 'position') return [[-20, 'nothing to say']];
  return topic === 'no-take-back' ? [[-14, 'only has to take back']] : [];
}
