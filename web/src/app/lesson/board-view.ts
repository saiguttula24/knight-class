import { NAME } from '../../../../api/src/chess/words';
import type { Game, LineMove, MomentFacts } from '../../../../api/src/contract';
import { afterMove, arrow, type BoardView, still, targetOf } from '../board/board-view';
import type { SquareMark } from '../board/board';
import { lastTry, type Progress } from './steps';
import { sayMove, sayPosition } from './words';

export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** The position after `index` moves of the game. A move that is a moment of the lesson carries its sign. */
export function inGame(game: Game, index: number, moments: MomentFacts[] = []): BoardView {
  const move = game.moves[index - 1];
  if (!move) return still(game.moves[0]?.before ?? START, 'Chess board. The starting position.');
  const moment = moments.find(({ ply }) => ply === move.ply);
  const marks = moment ? [{ square: targetOf(move.uci), sign: moment.mark }] : [];
  return {
    ...still(move.after, `Chess board. ${sayPosition(game, index)}.`),
    marks,
    lastMove: move.uci,
  };
}

/** What the board shows at each step of a moment. `checked` is the pupil's move while the engine looks at it. */
export function inMoment(facts: MomentFacts, progress: Progress, checked?: LineMove): BoardView {
  const { move, mark } = facts;
  const played = { square: targetOf(move.uci), sign: mark };
  const before = { fen: move.before, label: `Chess board. The position before ${sayMove(move)}.` };

  if (progress.step === 'checking' && checked) return afterMove(checked);
  if (progress.step === 'tried')
    return afterMove(lastTry(progress)!.line.moves.slice(0, 2).at(-1)!);
  if (progress.step === 'answer') return { ...before, ...showBoth(facts), movable: null };
  return {
    ...before,
    arrows: [arrow(move.uci, 'played')],
    marks: [played],
    movable: move.color,
    label: `${before.label} ${NAME[move.color]} to move.`,
  };
}

/** The move of the game and the better one side by side */
function showBoth(facts: MomentFacts): Pick<BoardView, 'arrows' | 'marks'> {
  const [played, better] = [facts.move.uci, facts.better.moves[0]?.uci];
  if (!better)
    return {
      arrows: [arrow(played, 'played')],
      marks: [{ square: targetOf(played), sign: facts.mark }],
    };
  const marks: SquareMark[] = [{ square: targetOf(better), sign: '!' }];
  if (targetOf(played) !== targetOf(better))
    marks.unshift({ square: targetOf(played), sign: facts.mark });
  return { arrows: [arrow(played, 'played'), arrow(better, 'better')], marks };
}
