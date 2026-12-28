import { describeMove, explainWithoutAi } from '../../../../api/src/chess';
import type { Explanation, Line, LineMove, MomentFacts } from '../../../../api/src/contract';
import type { TurningPoint } from '../rescue/turning-point';

/** A line that has only the UCI moves. Their words and positions are most of its size, and the rules tell them again. */
type PackedLine = Omit<Line, 'moves'> & { moves: string[] };

type PackedFacts = Omit<MomentFacts, 'move' | 'played' | 'better'> & {
  /** The position before the move */
  fen: string;
  played: PackedLine;
  better: PackedLine;
};

/** A turning point as the browser keeps it, a quarter of the size */
export type PackedPoint = Omit<TurningPoint, 'facts' | 'words'> & { facts?: PackedFacts };

export function pack({ facts, words, ...point }: TurningPoint): PackedPoint {
  if (!facts) return point;
  const { move, played, better, ...rest } = facts;
  return {
    ...point,
    facts: { ...rest, fen: move.before, played: packLine(played), better: packLine(better) },
  };
}

const packLine = ({ moves, ...line }: Line): PackedLine => ({
  ...line,
  moves: moves.map(({ uci }) => uci),
});

/** Facts and words are written again when somebody reads them. For a whole shelf at once, that would take a phone too long. */
export function unpack({ facts: packed, ...point }: PackedPoint): TurningPoint {
  if (!packed) return point;
  let facts: MomentFacts | undefined;
  let words: Explanation | undefined;
  return {
    ...point,
    get facts() {
      return (facts ??= unpackFacts(packed));
    },
    get words() {
      return (words ??= explainWithoutAi(this.facts!));
    },
  };
}

function unpackFacts({ fen, played, better, ...facts }: PackedFacts): MomentFacts {
  const line = unpackLine(played, fen);
  const { text, ...move } = line.moves[0];
  return {
    ...facts,
    move: { ply: facts.ply, ...move },
    played: line,
    better: unpackLine(better, fen),
  };
}

function unpackLine({ moves, ...line }: PackedLine, fen: string): Line {
  const steps: LineMove[] = [];
  for (const uci of moves) steps.push(describeMove(steps.at(-1)?.after ?? fen, uci));
  return { ...line, moves: steps };
}
