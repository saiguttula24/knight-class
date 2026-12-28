import { Chess } from 'chess.js';
import { fromMoves } from '../../../../api/src/chess';
import type { Color, GameMove, Mark } from '../../../../api/src/contract';
import type { SquareMark } from '../board/board';
import { arrow, type BoardView, still, targetOf } from '../board/board-view';
import type { PlayedGame } from '../games/game';
import type { RescueState } from '../rescue/rescue';
import type { Picture } from './film';

/** Milliseconds */
const LOOK_BEFORE = 800;
const LOOK_AT_THE_END = 450;
const ONE_MOVE_BACK = 55;
/** A long game goes back in bigger steps, so that nobody waits. */
const MOST_STEPS = 12;
const LOOK_AT_THE_ANSWER = 2200;

export interface Start {
  side: Color;
  /** The move of the game, and how bad it was */
  played?: GameMove;
  mark?: Mark;
  /** The one move that counts, on the very first board */
  only?: string;
}

/** Nobody has made a move yet or asked for help. */
export const isUntouched = ({ phase, good, help }: RescueState): boolean =>
  phase === 'your-move' && good === 0 && !help;

/** What the board shows in every phase of a rescue */
export function drawRescue(state: RescueState, start: Start): BoardView {
  const { phase, fen, lastMove, help, stop } = state;
  if (phase === 'stopped' && stop) {
    const [own] = stop.answer.moves;
    return {
      ...still(own.before, yourTurn(start.side)),
      movable: start.side,
      marks: [{ square: targetOf(own.uci), sign: '?' }],
      arrows: [arrow(own.uci, 'played')],
    };
  }
  if (phase !== 'your-move' || state.tooHard) return { ...still(fen, 'Chess board'), lastMove };
  const played = isUntouched(state) ? start.played?.uci : undefined;
  return {
    ...still(fen, yourTurn(start.side)),
    lastMove,
    movable: start.side,
    guide: start.only ?? help?.uci ?? help?.square,
    arrows: [
      ...(played ? [arrow(played, 'played')] : []),
      ...(help?.uci ? [arrow(help.uci, 'better')] : []),
    ],
    marks: [
      ...(played ? [{ square: targetOf(played), sign: start.mark ?? '?' }] : []),
      ...markCheck(fen),
    ],
  };
}

const yourTurn = (side: Color) =>
  `Chess board. You play ${side === 'white' ? 'White' : 'Black'}, and it is your turn.`;

/** The answer that punishes a bad move, for as long as one needs to see it */
export function filmAnswer({ answer }: NonNullable<RescueState['stop']>): Picture<BoardView>[] {
  const [own, reply] = answer.moves;
  const shown = reply ?? own;
  const marks: SquareMark[] = [{ square: targetOf(own.uci), sign: '?' }];
  return [
    {
      view: { ...still(shown.after, `Chess board. ${shown.text}`), lastMove: shown.uci, marks },
      time: LOOK_AT_THE_ANSWER,
    },
  ];
}

/** What the opponent has just played */
export function filmLastMove(game: PlayedGame, ply: number): Picture<BoardView>[] {
  const last = fromMoves(game.moves).moves[ply - 2];
  return last ? [{ view: still(last.before, 'Chess board'), time: LOOK_BEFORE }] : [];
}

/** The game goes back from its end to the move where it can still be won. */
export function filmRewind(game: PlayedGame, ply: number): Picture<BoardView>[] {
  const { moves } = fromMoves(game.moves);
  const back = moves
    .slice(ply)
    .map((move) => move.before)
    .reverse();
  const step = Math.ceil(back.length / MOST_STEPS);
  const frames = back.filter((_, index) => index % step === 0);
  return [
    { view: drawEnd(game), time: LOOK_AT_THE_END },
    ...frames.map((fen) => ({
      view: still(fen, 'Chess board. The game goes back.'),
      time: ONE_MOVE_BACK,
    })),
  ];
}

/** The last position of a game */
export function drawEnd(game: PlayedGame): BoardView {
  const last = fromMoves(game.moves).moves.at(-1)!;
  return { ...still(last.after, 'Chess board. The end of the game.'), lastMove: last.uci };
}

/** A king in check gets a sign, because then most moves are not possible. */
export function markCheck(fen: string): SquareMark[] {
  const chess = new Chess(fen);
  if (!chess.inCheck()) return [];
  const [square] = chess.findPiece({ type: 'k', color: chess.turn() });
  return [{ square, sign: '+' }];
}
