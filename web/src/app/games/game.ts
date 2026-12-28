import type { Color, Score } from '../../../../api/src/contract';

export type Site = 'lichess' | 'chess.com';
export type Speed = 'bullet' | 'blitz' | 'rapid' | 'classical' | 'daily';

/** A finished game from the normal starting position, seen by the visitor who played it. */
export interface PlayedGame {
  /** 'lichess:q7ZvsdUF', 'chess.com:1234567890', for pasted games 'pasted:' and a short hash of side and moves, ours: 'ours:opera-1858' */
  id: string;
  /** here: played on our page against our opponent */
  from: Site | 'pasted' | 'ours' | 'here';
  url?: string;
  side: Color;
  /** Safe to show: letters, digits, space, dot, hyphen and underscore, at most 40 characters. Empty if nobody knows who it was. */
  opponent: string;
  myRating?: number;
  opponentRating?: number;
  /** UCI moves from the starting position */
  moves: string[];
  result: 'lost' | 'drawn' | 'won';
  /** How it ended. time: the clock of the loser ran out. left: somebody left the game. */
  ending: 'mate' | 'resigned' | 'time' | 'left' | 'draw' | 'unknown';
  speed?: Speed;
  /** When it ended, in milliseconds since 1970 */
  playedAt?: number;
  /** Scores that the site has already, one for the position after every move, from White's side. Only if they are complete. */
  scores?: Score[];
}
