import type { Color, Game, LineMove, MomentFacts } from '../../../../api/src/contract';
import type { Arrow, SquareMark } from '../board/board';
import { lastTry, type Progress } from './steps';
import { NAME, sayMove, sayPosition } from './words';

/** Everything the board needs to draw one picture */
export interface BoardView {
  fen: string;
  lastMove?: string;
  arrows: Arrow[];
  marks: SquareMark[];
  /** Who may move, if anybody */
  movable: Color | null;
  /** For screen readers */
  label: string;
}

export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const quiet = { arrows: [], marks: [], movable: null };
const arrow = (uci: string, kind: Arrow['kind']): Arrow => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), kind });
const target = (uci: string): string => uci.slice(2, 4);

/** The position after a move of a line, with the move marked */
export const afterMove = (move: LineMove): BoardView => ({ ...quiet, fen: move.after, lastMove: move.uci, label: `Chess board. ${move.text}` });

/** The position after `index` moves of the game. A move that is a moment of the lesson carries its sign. */
export function inGame(game: Game, index: number, moments: MomentFacts[] = []): BoardView {
  const move = game.moves[index - 1];
  if (!move) return { ...quiet, fen: game.moves[0]?.before ?? START, label: 'Chess board. The starting position.' };
  const moment = moments.find(({ ply }) => ply === move.ply);
  const marks = moment ? [{ square: target(move.uci), sign: moment.mark }] : [];
  return { ...quiet, marks, fen: move.after, lastMove: move.uci, label: `Chess board. ${sayPosition(game, index)}.` };
}

/** What the board shows at each step of a moment. `checked` is the pupil's move while the engine looks at it. */
export function inMoment(facts: MomentFacts, progress: Progress, checked?: LineMove): BoardView {
  const { move, mark } = facts;
  const played = { square: target(move.uci), sign: mark };
  const before = { fen: move.before, label: `Chess board. The position before ${sayMove(move)}.` };

  if (progress.step === 'checking' && checked) return afterMove(checked);
  if (progress.step === 'tried') return afterMove(lastTry(progress)!.line.moves.slice(0, 2).at(-1)!);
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
  if (!better) return { arrows: [arrow(played, 'played')], marks: [{ square: target(played), sign: facts.mark }] };
  const marks: SquareMark[] = [{ square: target(better), sign: '!' }];
  if (target(played) !== target(better)) marks.unshift({ square: target(played), sign: facts.mark });
  return { arrows: [arrow(played, 'played'), arrow(better, 'better')], marks };
}
