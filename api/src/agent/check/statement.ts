import type { Color, Idea, Line } from '../../contract';
import { nameOf, other, squaresOf, type Board } from '../../chess/board';
import { PIECE } from '../../chess/words';
import type { Scene, Step } from '../scene';
import { readSentence, type Noun, type Sentence } from './language';

/** What the AI writes: the parts of a lesson, or the answer to a question */
export type Field = 'hint' | 'problem' | 'better' | 'answer';

export interface Statement extends Sentence {
  original: string;
  scene: Scene;
  /** The sentences before it, because "it" can stand for a piece in one of them */
  earlier: Sentence[];
}

export const readStatement = (original: string, scene: Scene, earlier: string[]): Statement =>
  ({ ...readSentence(original, scene), original, scene, earlier: earlier.map((sentence) => readSentence(sentence, scene)) });

/** Every place of a sentence where such words stand */
export const findAll = ({ text }: Statement, pattern: RegExp) => [...text.matchAll(new RegExp(pattern, 'g'))].map((match) => ({ match, start: match.index, end: match.index + match[0].length }));

/** What nobody has said cannot be wrong. */
export const isShown = (color: Color | undefined, wanted: Color | undefined) => !color || !wanted || color === wanted;

// ---------------------------------------------------------- pieces and lines

export const describe = ({ kind, color, square }: Noun) => `${color ? `${color} ` : ''}${kind ? PIECE[kind] : 'piece'}${square === undefined ? '' : ` on ${nameOf(square)}`}`;
export const withArticle = (noun: Noun) => `the ${describe(noun)}`;

/** The squares of a board on which such a piece stands. 'A piece' can be anything but a pawn or a king. */
export const findPieces = (board: Board, { kind, color, square, file }: Noun): number[] => (['white', 'black'] as const).filter((side) => isShown(color, side))
  .flatMap((side) => squaresOf(board, side, kind))
  .filter((at) => (square === undefined || at === square) && (file === undefined || at % 8 === file) && (kind || !'pk'.includes(board[at]?.kind ?? 'p')));

/** 'Nb5 wins a rook' is about the lines that begin with Nb5, and only without such a move about all of them. */
export function pickLines({ moves, scene, text }: Statement): Line[] {
  const named = /\b(?:instead|rather than)\b/.test(text) ? [] : moves.flatMap(({ steps }) => steps.filter(({ isFirst }) => isFirst).map(({ line }) => line));
  return named.length > 0 ? named : scene.lines;
}

export const pickSteps = (statement: Statement) => pickLines(statement).flatMap((line) => statement.scene.steps.filter((step) => step.line === line));

export const TAKES = /\b(?:takes?|took|taken|taking|captur(?:es?|ed|ing)|recaptur(?:es?|ed|ing)|grabs?|grabbed|grabbing|snatch(?:es|ed)?)\b/;

export const isCapturedBy = (step: Step, object: Noun) => !!step.captured
  && (object.kind ? step.captured === object.kind : step.captured !== 'p') && isShown(object.color, other(step.color)) && (object.square === undefined || object.square === step.to);
export const isMovedBy = (step: Step, subject: Noun) => (!subject.kind || step.piece.kind === subject.kind)
  && isShown(subject.color, step.color) && (subject.square === undefined || subject.square === step.from || subject.square === step.to);

/** What the code found in the lines, in its own words */
export const findIdeas = ({ lines }: Scene, wanted: Idea[]): string[] => lines.flatMap(({ ideas }) => ideas).filter(({ idea }) => wanted.includes(idea)).map(({ text }) => text);

export const NUMBERS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
