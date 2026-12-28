import { Chess } from 'chess.js';
import type { SoundName } from '../sound/sound';

/** What is on the board, as far as one can hear it */
export interface Heard {
  /** The rescue or the match. Another one makes no sound just because it is there. */
  game: object;
  fen: string;
  /** Good moves so far */
  good: number;
  /** A bad move was stopped, and `fen` is the position before it. */
  isStopped: boolean;
}

export type Played = [name: SoundName, step?: number];

/** The sound that belongs to a change on the board. Taking a move back is silent. */
export function soundBetween(before: Heard | undefined, now: Heard): Played | undefined {
  if (before?.game !== now.game) return undefined;
  if (now.isStopped) return before.isStopped ? undefined : ['stop'];
  if (now.fen !== before.fen) return [soundOfMove(before.fen, now.fen)];
  return now.good > before.good ? ['step', now.good] : undefined;
}

function soundOfMove(before: string, after: string): SoundName {
  if (new Chess(after).inCheck()) return 'check';
  return countPieces(after) < countPieces(before) ? 'capture' : 'move';
}

const countPieces = (fen: string): number => fen.split(' ')[0].replace(/[^a-z]/gi, '').length;
