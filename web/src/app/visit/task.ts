import { fromMoves } from '../../../../api/src/chess';
import type { GameMove } from '../../../../api/src/contract';
import type { PlayedGame } from '../games/game';
import type { ShelfKing } from '../kings/king';
import type { OurKing } from '../kings/ours';
import type { TurningPoint } from '../rescue/turning-point';

/**
 * A king that waits on the board, wherever it comes from.
 * first: the one that everybody sees first. recall: it wobbles and wants to see its key move once more.
 */
export interface Task {
  kind: 'first' | 'own' | 'recall' | 'day' | 'famous' | 'friend';
  game: PlayedGame;
  point: TurningPoint;
  /** Good moves until it stands. Without a number, the rescue decides. */
  goal?: number;
  ours?: OurKing;
  /** Somebody else has lost this game. */
  isGuest?: boolean;
}

export const sameTask = (a?: Task, b?: Task): boolean =>
  a?.kind === b?.kind && a?.game.id === b?.game.id;

/** A king of ours. When it stands, it goes to the shelf like the others. */
export const taskOfOurs = (kind: 'first' | 'day' | 'famous', ours: OurKing): Task => ({
  kind,
  ours,
  game: ours.game,
  point: ours.point,
  goal: ours.goal,
});

/** Undefined as long as the engine has not looked at the game */
export function taskOfKing({ game, point, standing, isGuest }: ShelfKing): Task | undefined {
  if (!point) return undefined;
  return standing === 'wobbling'
    ? { kind: 'recall', game, point, isGuest, goal: 1 }
    : { kind: 'own', game, point, isGuest };
}

/** Where a rescue starts, and how the game went on there. After a loss on time nobody made the next move. */
export function startOf({ game, point }: { game: PlayedGame; point: Pick<TurningPoint, 'ply'> }): {
  fen: string;
  moves: string[];
  played?: GameMove;
} {
  const { moves } = fromMoves(game.moves);
  const played = moves[point.ply - 1];
  const fen = played ? played.before : moves[moves.length - 1].after;
  return { fen, moves: game.moves.slice(0, point.ply - 1), played };
}
