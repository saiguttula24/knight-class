import { createScene, type Scene, type Seen } from '../../src/agent/scene';
import { chanceToWin, describeLine, findFacts, fromMoves, judge } from '../../src/chess';
import type { Evaluation, Game, MomentFacts, Score } from '../../src/contract';

// Moments with lines that the engine once gave, so these tests need no engine and never change.

const evaluate = (score: Score, line: string): Evaluation => ({ score, line: line.split(' '), depth: 16 });

function createMoment(moves: string, played: Evaluation, better: Evaluation): { game: Game; facts: MomentFacts } {
  const game = fromMoves(moves.split(' ')), { ply, color } = game.moves[game.moves.length - 1]!;
  const [chanceBefore, chanceAfter] = [chanceToWin(better.score, color), chanceToWin(played.score, color)];
  return { game, facts: findFacts(game, { ply, mark: judge(better, played, color) ?? '?!', chanceBefore, chanceAfter }, played, better) };
}

const tryLine = ({ move }: MomentFacts, score: Score, moves: string) => describeLine(move.before, moves.split(' '), 'tried', score, move.color);

const PUPIL = 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 d2d3 g8f6 b1c3 e8g8 c1g5 h7h6 g5f6 d8f6 c3d5 f6g6 e1g1 d7d6 c2c3 c5b6 a2a4 c6a5 d5b6 a7b6 c4a2 c8g4 h2h3 g4h3 f3h4 g6g5 '
  + 'd1f3 h3e6 a2e6 f7e6 f3h3 g5f4 h4g6 f4g5 g6f8 a8f8 b2b4 a5c6 h3e6 g8h8 e6h3 c6e7 a4a5 e7g6 a5b6 g6f4 h3g3';
const OPERA = 'e2e4 e7e5 g1f3 d7d6 d2d4 c8g4 d4e5 g4f3 d1f3 d6e5 f1c4 g8f6 f3b3 d8e7 b1c3 c7c6 c1g5 b7b5 c3b5 c6b5';
const VIENNA = 'e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 g8f6 d1d3 e7e5 d4e5 d8a5 c1d2 a5e5 e1c1 f6e4';
const until = (moves: string, count: number) => moves.split(' ').slice(0, count).join(' ');

/** 12. Nxb6 overlooks the fork 12. Ne7+ of king and queen. White is the pupil. */
export const missedFork = createMoment(until(PUPIL, 23), evaluate({ cp: -1 }, 'a7b6 c4d5 c8h3 f3h4 g6g5'), evaluate({ cp: 664 }, 'd5e7 g8h7 e7g6 f7g6 c4d5 c7c6 d5a2'));
/** 12. Nxc7 takes a pawn and loses the knight. */
export const greedyKnight = tryLine(missedFork.facts, { cp: -507 }, 'd5c7 b6c7 c4a2');
/** 14. h3 loses a pawn, because the pawn on g2 is pinned. */
export const pinnedPawn = createMoment(until(PUPIL, 27), evaluate({ cp: -178 }, 'g4h3 f3e1 h3g4 f2f3 g4e6'), evaluate({ cp: 10 }, 'f1e1 a5c6 e1e3 c6e7 a2c4'));
/** 26. Qg3 runs into the fork 26… Ne2+. */
export const lostQueen = createMoment(PUPIL, evaluate({ cp: -469 }, 'f4e2 g1h2 e2g3 f2g3 g5h5'), evaluate({ cp: 106 }, 'h3f3 c7b6 a1e1 f8f6'));
/** 10… cxb5 takes a knight, and White gets more for it. Black is the pupil. */
export const operaPin = createMoment(OPERA, evaluate({ cp: 653 }, 'c4b5 b8d7 e1c1 e7c5 g5f6 g7f6 b5d7 e8e7 c1b1 c5b6 d7b5'), evaluate({ cp: 395 }, 'e7b4 b3b4 f8b4 c2c3 c6b5 c4b5'));
/** 8… Nxe4 takes a knight and is mated in three. */
export const viennaMate = createMoment(VIENNA, evaluate({ mate: 3 }, 'd3d8 e8d8 d2g5 d8e8 d1d8'), evaluate({ cp: 148 }, 'f8e7 e4f6 e7f6 g1f3 e8g8'));

const see = (facts: MomentFacts, tried: Seen['tried'] = []): Scene => createScene(facts.move.color, [{ facts, tried }]);

export const scenes = {
  fork: see(missedFork.facts, [greedyKnight]), pin: see(pinnedPawn.facts), queen: see(lostQueen.facts), opera: see(operaPin.facts), mate: see(viennaMate.facts),
  /** The three moments of the pupil together, for the summary */
  game: createScene('white', [{ facts: missedFork.facts, tried: [greedyKnight] }, { facts: pinnedPawn.facts, tried: [] }, { facts: lostQueen.facts, tried: [] }]),
};
export type SceneName = keyof typeof scenes;
