import type { PlayedGame } from '../games/game';
import type { TurningPoint } from '../rescue/turning-point';

/** up: won back. wobbling: won back, and it wants to see the key move once more. firm: it stands forever. */
export type Standing = 'down' | 'up' | 'wobbling' | 'firm';

/** A lost game of the visitor */
export interface King {
  game: PlayedGame;
  /** waiting: the engine has not looked at the game yet. If the game was not lost and has nothing to win back, the king leaves. */
  look: 'waiting' | 'ready';
  point?: TurningPoint;
  wonBackAt?: number;
  /** gave-up: the opponent gave up. held: an open position was saved. */
  ending?: 'mate' | 'gave-up' | 'held';
  /** How often the key move was found again, 0 to 4. After four times it stands firm. */
  remembered: number;
  /** From this moment on it wobbles, as soon as there is room: never more than three on one day */
  wobblesAt?: number;
  /** Somebody else's game: one of ours, or from a friend. It says nothing about the habits of the visitor. */
  isGuest?: boolean;
}

export interface ShelfKing extends King {
  standing: Standing;
  /** Arrived since the last visit */
  isNew: boolean;
}
