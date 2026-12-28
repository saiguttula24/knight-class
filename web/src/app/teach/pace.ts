/** Milliseconds. Most searches are done by then, and a person takes about as long. */
const LEAST = 1100;
/** After one very slow search, the rest of the game must not become slow as well. */
const MOST = 2500;
/** No two moves take exactly as long. */
const SPREAD = 500;

/**
 * How long the opponent takes for its moves. An offer is found faster than a normal move, and the move before it needs
 * the longest search. A pupil would feel that. So every move takes as long as the longest search so far, and a little more.
 */
export class Pace {
  private longest = LEAST;

  constructor(private readonly random: () => number = Math.random) {}

  /** What is left to wait after a search that has taken `spent` milliseconds */
  rest(spent: number): number {
    this.longest = Math.min(MOST, Math.max(this.longest, spent));
    return Math.max(0, this.longest + this.random() * SPREAD - spent);
  }
}
