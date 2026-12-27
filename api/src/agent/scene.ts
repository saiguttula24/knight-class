import type { Color, Game, Line, LineMove, MomentFacts } from '../contract';
import { describeLine, describeMove, readMove } from '../chess';
import { other, squareOf, type Board, type Kind } from '../chess/board';
import { toStep, type Step as PlayedStep } from '../chess/study';

/** One move of a line, with everything that a sentence can say about it */
export interface Step extends PlayedStep {
  line: Line;
  /** The number in the notation: 14 for 14. Nb5 and for 14… Qxb2 */
  number: number;
  isFirst: boolean;
}

/** A position of a line, and the moves that follow there */
export interface Position {
  board: Board;
  rest: Step[];
}

/** A moment, and the moves that somebody tried there with the engine */
export interface Seen {
  facts: MomentFacts;
  tried: Line[];
  /** What the other side has just played. A good hint often starts there. */
  last?: LineMove;
}

export function seeMoment({ moves }: Game, facts: MomentFacts, tried: Line[] = []): Seen {
  const last = moves[facts.ply - 2];
  return { facts, tried, ...(last && { last: describeMove(last.before, last.uci) }) };
}

/** Everything that the engine and the rules have shown. A text may only talk about this. */
export interface Scene {
  /** Whose mistakes these are, so this side is "you" */
  side: Color;
  moments: Seen[];
  lines: Line[];
  steps: Step[];
  positions: Position[];
  boards: Board[];
}

const numberOf = ({ before }: Pick<LineMove, 'before'>) => Number(before.split(' ')[5]);

/** 'White threatens checkmate with Qxf7#.' No line shows this move, because the other side prevents it. */
function findThreat({ move, dangers }: MomentFacts): Line[] {
  const text = dangers.find((danger) => danger.includes('threatens checkmate')), san = /with (\S+)\.$/.exec(text ?? '')?.[1];
  if (!text || !san) return [];
  const enemy = other(move.color), [pieces, , castling] = move.before.split(' ');
  const fen = `${pieces} ${enemy.charAt(0)} ${castling} - 0 ${numberOf(move) + (enemy === 'white' ? 1 : 0)}`;
  const uci = readMove(fen, san);
  return uci ? [describeLine(fen, [uci], 'tried', { mate: enemy === 'white' ? 1 : -1 }, move.color)] : [];
}

export function createScene(side: Color, moments: Seen[]): Scene {
  const lines = moments.flatMap(({ facts, tried }) => [facts.played, facts.better, ...tried, ...findThreat(facts)]);
  const readStep = (line: Line, move: LineMove, isFirst: boolean): Step => ({ ...toStep(move), line, number: numberOf(move), isFirst });
  const played = lines.map((line) => line.moves.map((move, index) => readStep(line, move, index === 0)));
  // What the other side has just played belongs to the story as well.
  const last = moments.flatMap(({ facts, last: move }) => (move ? [readStep(facts.played, move, false)] : []));
  const positions = [
    ...played.flatMap((steps) => steps.flatMap(({ before, after }, index): Position[] => [...(index === 0 ? [{ board: before, rest: steps }] : []), { board: after, rest: steps.slice(index + 1) }])),
    ...last.map((step): Position => ({ board: step.before, rest: [step] })),
  ];
  return { side, moments, lines, steps: [...played.flat(), ...last], positions, boards: positions.map(({ board }) => board) };
}

/** '14. Nb5' or '14… Qxb2' */
export const writeMove = (move: Pick<LineMove, 'before' | 'san' | 'color'>) => `${numberOf(move)}${move.color === 'white' ? '.' : '…'} ${move.san}`;

const LETTERS: Record<string, Kind> = { K: 'k', Q: 'q', R: 'r', B: 'b', N: 'n' };

/** The steps that a written move can mean: 'Nb5', 'Nxb5' and 'N3b5' are the same if the engine's lines have it. */
export function findSteps(san: string, { steps }: Scene): Step[] {
  const plain = san.replace(/0/g, 'O').replace(/[+#!?]/g, '');
  if (plain.startsWith('O')) return steps.filter(({ move }) => move.san.replace(/[+#]/g, '') === plain);
  const [, letter = '', file, rank, target = '', promotion] = /^([KQRBN])?([a-h])?([1-8])?x?([a-h][1-8])(?:=?([QRBN]))?$/.exec(plain) ?? [];
  const kind = LETTERS[letter] ?? 'p', square = squareOf(target);
  return steps.filter(({ piece, to, move, promotion: becomes }) => piece.kind === kind && to === square
    && (!file || move.uci.startsWith(file)) && (!rank || move.uci.charAt(1) === rank) && (!promotion || becomes === LETTERS[promotion]));
}
