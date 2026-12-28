import type { Color } from '../contract';
import { Chess } from 'chess.js';
import { afterCheck, bestExchange, captureGain, isAllowed, nameOf, other, rankOf, reach, type Board } from './board';
import { mateInOne, piecesInDanger } from './danger';
import type { Step } from './study';
import { NAME, PIECE, pieceOn, piecesOf, theirs } from './words';

const OPENING_MOVES = 12;

export interface Purpose {
  aim: 'stops-mate' | 'helps' | 'attacks' | 'trades' | 'castles' | 'develops' | 'center';
  text: string;
}

/** What a move does, as far as the board proves it, the most important reason first. `next` is the answer to it. */
export function purposes(step: Step, me: Color, next?: Step): Purpose[] {
  const mate = stopsMate(step, me);
  if (mate && step.captured) return [{ aim: 'stops-mate', text: mate }];
  const all: [Purpose['aim'], string | undefined][] = [
    ['stops-mate', mate],
    ['helps', mate ? undefined : helpsPiece(step, me)],
    ['attacks', attacks(step, me)],
    ['trades', trades(step, me, next)],
    ['castles', step.move.san.startsWith('O-O') ? 'The king leaves the middle, and the rook comes into the game.' : undefined],
    ['develops', develops(step)],
    ['center', takesCenter(step)],
  ];
  return all.flatMap(([aim, text]) => (text ? [{ aim, text }] : []));
}

/** The words of a move and what it is good for, without saying twice that it is check or what it takes */
export function tellMove(step: Step, me: Color, next?: Step): string[] {
  const found = purposes(step, me, next);
  const isTold = found.some(({ aim }) => aim === 'trades' || (aim === 'stops-mate' && step.captured));
  if (isTold) return found.map(({ text }) => text);
  const reasons = found.map(({ text }) => text.replace('gives check and attacks', 'attacks'));
  return [step.move.text, ...reasons.filter((text) => text !== 'It gives check.')];
}

function stopsMate({ move, color, to, before, after }: Step, me: Color): string | undefined {
  const enemy = other(color);
  const threat = mateInOne(move.before, enemy);
  if (!threat || mateInOne(move.after, enemy)) return undefined;
  if (to === threat.from) return `It takes the ${pieceOn(before, to)}, which threatens checkmate.`;
  if (reach(after, to).includes(threat.to)) return `It protects ${nameOf(threat.to)}, where ${enemy === me ? 'you want' : `${NAME[enemy]} wants`} to give checkmate.`;
  if (after[threat.from]?.kind !== 'p' && !reach(after, threat.from).includes(threat.to)) {
    return `It blocks the way of ${theirs(enemy, me)} ${pieceOn(before, threat.from)}, so ${threat.san} is not possible any more.`;
  }
  return `It stops the checkmate on ${nameOf(threat.to)}.`;
}

function helpsPiece({ color, from, to, before, after }: Step, me: Color): string | undefined {
  const enemy = other(color);
  const whose = theirs(color, me);
  const rule = afterCheck(after, enemy);
  for (const square of piecesInDanger(before, color)) {
    if (bestExchange(after, square === from ? to : square, enemy, rule) > 0) continue;
    if (square === from && before[from]?.kind === 'p') continue;
    if (square === from) return `It brings ${whose} ${PIECE[before[from]?.kind ?? 'p']} to safety.`;
    return reach(after, to).includes(square) ? `It protects ${whose} ${pieceOn(after, square)}.` : `After it, ${whose} ${pieceOn(after, square)} is safe.`;
  }
  return undefined;
}

function attacks({ move, color, to, before, after }: Step, me: Color): string | undefined {
  const targets = newTargets(before, after, to, color);
  const isCheck = move.san.endsWith('+');
  if (targets.length === 0) return isCheck ? 'It gives check.' : undefined;
  return `It ${isCheck ? 'gives check and ' : ''}attacks ${piecesOf(theirs(other(color), me), after, targets)}.`;
}

/** Pieces that the moved piece can take next, and that were safe before */
const newTargets = (before: Board, after: Board, to: number, color: Color): number[] => reach(after, to).filter((square) => {
  const target = after[square];
  return target && target.color !== color && target.kind !== 'p' && target.kind !== 'k'
    && isAllowed(after, to, square) && captureGain(after, to, square) > 0 && bestExchange(before, square, color) <= 0;
});

function trades({ color, to, piece, captured, before }: Step, me: Color, next?: Step): string | undefined {
  if (!captured || next?.to !== to || captured === 'p' || piece.kind === 'p' || !before[to]) return undefined;
  return `It trades ${theirs(color, me)} ${PIECE[piece.kind]} for ${theirs(other(color), me)} ${pieceOn(before, to)}.`;
}

function develops({ move, color, from, piece }: Step): string | undefined {
  const isFirstRow = rankOf(from) === (color === 'white' ? 0 : 7);
  return isFirstRow && 'nb'.includes(piece.kind) && isOpening(move.before) ? 'It brings a new piece into the game.' : undefined;
}

const takesCenter = ({ move, to, piece }: Step): string | undefined =>
  (piece.kind === 'p' && ['d4', 'e4', 'd5', 'e5'].includes(nameOf(to)) && isOpening(move.before) ? 'It puts a pawn in the center.' : undefined);

const isOpening = (fen: string): boolean => Number(fen.split(' ')[5]) <= OPENING_MOVES;

/** True if the other side cannot play this move any more in the given position, because the way is closed or the piece is gone */
export const isPrevented = (answer: Step, fen: string): boolean =>
  !new Chess(fen).moves({ verbose: true }).some((move) => move.lan === answer.move.uci);
