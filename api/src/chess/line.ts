import type { Color, Line, Score } from '../contract';
import { findIdeas } from './ideas';
import { chanceToWin } from './judge';
import { describeTrade } from './material';
import { studyLine, type Step } from './study';

/**
 * A line in words. It ends where everything is settled, so it can be shorter than the moves of the engine.
 * `earlier` are the captures right before it, if it starts in the middle of an exchange.
 */
export function describeLine(fen: string, uci: string[], kind: Line['kind'], score: Score, side: Color, earlier: Step[] = []): Line {
  const study = studyLine(fen, uci, score, earlier);
  return {
    kind,
    moves: study.steps.map((step) => step.move),
    score,
    chance: chanceToWin(score, side),
    ideas: findIdeas(study).map(({ idea, text }) => ({ idea, text })),
    material: study.trade && describeTrade(study.trade),
  };
}
