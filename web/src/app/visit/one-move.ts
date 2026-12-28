import { signal } from '@angular/core';
import { describeMove } from '../../../../api/src/chess';
import { NAME } from '../../../../api/src/chess/words';
import type { Line } from '../../../../api/src/contract';
import type { RescueState } from '../rescue/rescue';

/** Milliseconds. Whoever has never played chess may not know what to do with a glowing square. */
const HESITATION = 5000;

/** The very first king. One move wins it back, the board leads everybody to it, and no engine has to wake up. */
export class OneMove {
  private readonly now;
  readonly state;
  private readonly hesitation = setTimeout(() => this.askForHelp(), HESITATION);

  /** `lost` is how the game went on: the move that lost it, and the answer. */
  constructor(
    fen: string,
    private readonly uci: string,
    private readonly lost?: Line,
  ) {
    this.now = signal<RescueState>({ phase: 'your-move', fen, good: 0, goal: 1, chance: 100 });
    this.state = this.now.asReadonly();
  }

  async play(uci: string): Promise<void> {
    if (uci === this.uci) return this.win();
    return uci === this.lost?.moves[0].uci ? this.lose(this.lost) : this.askForHelp();
  }

  /** Draws the move as an arrow */
  askForHelp(): void {
    const help = {
      level: 3,
      text: 'Take the glowing piece along the arrow.',
      uci: this.uci,
    } as const;
    this.now.update((state) => ({ ...state, phase: 'your-move', stop: undefined, help }));
  }

  close(): void {
    clearTimeout(this.hesitation);
  }

  private win(): void {
    this.close();
    const { after } = describeMove(this.state().fen, this.uci);
    this.now.set({
      phase: 'won-back',
      fen: after,
      lastMove: this.uci,
      good: 1,
      goal: 1,
      chance: 100,
      ending: { kind: 'mate', clean: true },
    });
  }

  private lose(answer: Line): void {
    this.close();
    const [{ san, uci, color }] = answer.moves;
    const text = `That is how ${NAME[color]} lost.`;
    this.now.update((state) => ({
      ...state,
      phase: 'stopped',
      stop: { san, uci, isFromGame: true, answer, text },
    }));
  }
}
