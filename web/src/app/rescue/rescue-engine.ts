import type { Look } from './turning-point';

/** What a rescue and a match need. The tests bring their own. */
export interface RescueEngine {
  /** Score and best play for a position, at full strength */
  look: Look;
  /** A legal move, as UCI, that a person of about this rating could play */
  reply(fen: string, options: ReplyOptions): Promise<string>;
}

export interface ReplyOptions {
  rating: number;
  /** In a rescue the opponent does not lose at once, and he avoids positions that were on the board before. */
  rescue?: { positions: string[] };
  signal?: AbortSignal;
}
