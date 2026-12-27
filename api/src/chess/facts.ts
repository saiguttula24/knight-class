import type { Color, Evaluation, Game, GameMove, Moment, MomentFacts } from '../contract';
import { bestExchange, boardOf, checkers, nameOf, other, type Board } from './board';
import { mateInOne, piecesInDanger, whyInDanger } from './danger';
import { GameError } from './read-game';
import { describeLine } from './line';
import { describeBalance } from './material';
import { toStep, type Step } from './study';
import { NAME, PIECE, capital, list, pieceOn, theirs } from './words';

const MOST_DANGERS = 5;

/**
 * Everything about a moment. `played` is the evaluation after the move, `better` the one before it.
 *
 * Take both from `withHindsight(game, evaluations)`, as `pickMoments` does. A short search overlooks some sacrifices, and with its
 * own evaluation the facts would say that nothing happened after a move that allowed checkmate. If `better` begins with the
 * move of the game, the engine has to look deeper first, because these facts cannot show what was better.
 */
export function findFacts(game: Game, moment: Moment, played: Evaluation, better: Evaluation): MomentFacts {
  const move = game.moves[moment.ply - 1];
  if (!move) throw new GameError(`This game has no half-move number ${moment.ply}.`);
  const exchange = exchangeBefore(game, move);
  const earlier = (uci?: string) => (uci?.slice(2, 4) === exchange[0]?.move.uci.slice(2, 4) ? exchange : []);
  const { ply, mark, chanceBefore, chanceAfter } = moment;
  return {
    ply, mark, chanceBefore, chanceAfter, move,
    balance: describeBalance(boardOf(move.before)),
    played: describeLine(move.before, [move.uci, ...played.line], 'played', played.score, move.color, earlier(move.uci)),
    better: describeLine(move.before, better.line, 'better', better.score, move.color, earlier(better.line[0])),
    dangers: findDangers(move.before, move.color, exchange[exchange.length - 1]),
  };
}

/** The captures on one square that lead up to the move. If the move takes back there, they count as well. */
function exchangeBefore(game: Game, move: GameMove): Step[] {
  const steps: Step[] = [];
  for (let index = move.ply - 2; index >= 0; index--) {
    const earlier = game.moves[index];
    if (!earlier?.san.includes('x') || (steps[0] && steps[0].move.uci.slice(2, 4) !== earlier.uci.slice(2, 4))) break;
    steps.unshift(toStep({ ...earlier, text: '' }));
  }
  return steps;
}

function findDangers(fen: string, me: Color, last?: Step): string[] {
  const board = boardOf(fen);
  const enemy = other(me);
  const attack = (square: number) => capital(`${theirs(board[square]?.color ?? me, me)} ${pieceOn(board, square)} ${whyInDanger(board, square, me)}.`);
  const canTakeBack = last?.captured && bestExchange(board, last.to, me) > 0;
  return [
    ...sayCheck(board, me),
    ...(canTakeBack && last.captured ? [`${NAME[enemy]} has just taken your ${PIECE[last.captured]}, and you can take back on ${nameOf(last.to)}.`] : []),
    ...sayMate(fen, board, me),
    ...piecesInDanger(board, me).map(attack),
    ...piecesInDanger(board, enemy).filter((square) => !canTakeBack || square !== last.to).map(attack),
  ].slice(0, MOST_DANGERS);
}

function sayCheck(board: Board, me: Color): string[] {
  const from = checkers(board, me);
  return from.length > 0 ? [`You are in check from ${list(from.map((square) => `the ${pieceOn(board, square)}`))}.`] : [];
}

function sayMate(fen: string, board: Board, me: Color): string[] {
  const threat = checkers(board, me).length === 0 ? mateInOne(fen, other(me)) : undefined;
  return [
    ...(mateInOne(fen, me) ? ['You can give checkmate in one move.'] : []),
    ...(threat ? [`${NAME[other(me)]} threatens checkmate with ${threat.san}.`] : []),
  ];
}
