import { nameOf, reach } from '../../../../../api/src/chess/board';
import { findIdeas } from '../../../../../api/src/chess/ideas';
import { studyLine, type Study } from '../../../../../api/src/chess/study';
import type { Evaluation, Score } from '../../../../../api/src/contract';
import type { Compare, Pattern } from '../contract';
import { chanceIn } from '../reader/chance';

/** A checkmate in hundredths of a pawn. A near one counts more than one far away. */
const MATE = 10_000;
/**
 * Most ideas fail already in the short look. The second one is the same with which the reader looks at old games. The last
 * one is there because a chance that is none would be the worst thing to show to a pupil.
 */
const LOOKS = [
  { lines: 2, depth: 7, time: 150 },
  { lines: 2, depth: 12, time: 1500, isFresh: true },
  { lines: 2, depth: 16, time: 900 },
];

/** The pattern in a line of the pupil: the first move makes it, and the line uses it. */
export interface Sight {
  pattern: Pattern;
  study: Study;
  /** What the finder says about it */
  text: string;
  /** The pieces that belong together: the attacker with each of its targets */
  links: [from: string, to: string][];
}

/** A chance of the pupil, by the rules of the reader */
export interface Seen extends Sight {
  uci: string;
  /** What the position is worth for the pupil, in hundredths of a pawn */
  score: number;
}

export const pointsOf = (score: Score): number =>
  'cp' in score ? score.cp : Math.sign(score.mate) * MATE - 10 * score.mate;

/** The pattern of the first move, with the words and the drawing for it. White is the pupil and to move. */
export function seePattern(
  fen: string,
  { line, score }: Evaluation,
  pattern: Pattern,
): Sight | undefined {
  const study = studyLine(fen, line, score);
  const found = findIdeas(study, 'white').find(({ idea, at }) => idea === pattern && at === 0);
  if (!found || !isExplained(pattern, found.text)) return undefined;
  return { pattern, study, text: found.text, links: linksOf(pattern, study, found.text) };
}

/** If a piece is pinned twice, the finder can name the wrong pin. Only the king forbids it to take back. */
const isExplained = (pattern: Pattern, text: string): boolean =>
  pattern !== 'pin' || text.includes('pinned to the king');

/** The words of the finder name every piece of the pattern with its square, so the drawing shows what they say. */
function linksOf(pattern: Pattern, { steps }: Study, text: string): [string, string][] {
  const [first, second, third, fourth, ...more] = [...text.matchAll(/ on ([a-h][1-8])/g)].map(
    ([, square]) => square,
  );
  // 'Your knight on c7 attacks Black's king on e8 and the rook on a8 at the same time.'
  if (pattern === 'fork') {
    return [second, third, fourth, ...more].flatMap((target) => (target ? [[first, target]] : []));
  }
  // 'Black's pawn on g7 cannot take back on h6. It is pinned to the king on g8 by your queen on g4.'
  if (pattern === 'pin')
    return [
      [fourth, first],
      [first, third],
    ];
  // 'Your knight moves from e5 and opens the line from the rook on e1 to Black's king on e8.'
  const { after, to } = steps[0];
  const own = reach(after, to).find(
    (square) =>
      after[square]?.color === 'black' && after[square].kind !== 'p' && nameOf(square) !== second,
  );
  return [
    [first, second],
    ...(own === undefined ? [] : [[nameOf(to), nameOf(own)] as [string, string]]),
  ];
}

/** The chance that the pupil has in this position, if it is one for this pattern */
export async function findChance(
  compare: Compare,
  fen: string,
  pattern: Pattern,
  signal?: AbortSignal,
): Promise<Seen | undefined> {
  let answer: Evaluation[] = [];
  for (const look of LOOKS) {
    answer = await compare(fen, { ...look, signal });
    if (chanceIn(fen, answer) !== pattern) return undefined;
  }
  const [best] = answer;
  const sight = seePattern(fen, best, pattern);
  return sight && { ...sight, uci: best.line[0], score: pointsOf(best.score) };
}
