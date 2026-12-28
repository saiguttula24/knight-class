import { other } from '../../../../api/src/chess/board';
import type { Color } from '../../../../api/src/contract';
import type { PlayedGame } from './game';

/** A game before we know whose it is */
export interface FinishedGame {
  players: Record<Color, { name: string; rating?: number }>;
  /** Missing after a draw */
  winner?: Color;
  ending: PlayedGame['ending'];
  moves: string[];
}

/** What we know about the visitor whose game it is */
export interface Whose {
  side?: Color;
  name?: string;
}

/** The side of the player with this name. Nobody has one side in a game against themselves. */
export function sideNamed(name: string, players: FinishedGame['players']): Color | undefined {
  const sides = (['white', 'black'] as const).filter(
    (color) => players[color].name.toLowerCase() === name.toLowerCase(),
  );
  return sides.length === 1 ? sides[0] : undefined;
}

/** If nobody knows whose game it is, it belongs to the loser, because we win lost games back. */
export function sideOf(
  { side, name }: Whose,
  players: FinishedGame['players'],
  winner?: Color,
): Color {
  const named = name ? sideNamed(name, players) : undefined;
  return side ?? named ?? (winner ? other(winner) : 'white');
}

/** The game as the player of one side sees it */
export function seenBy(side: Color, { players, winner, ending, moves }: FinishedGame) {
  const [me, opponent] = [players[side], players[other(side)]];
  return {
    side,
    opponent: opponent.name,
    myRating: me.rating,
    opponentRating: opponent.rating,
    moves,
    result: !winner ? 'drawn' : winner === side ? 'won' : 'lost',
    ending: winner ? ending : 'draw',
  } satisfies Partial<PlayedGame>;
}
