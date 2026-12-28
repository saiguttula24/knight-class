import { Chess, type Move } from 'chess.js';
import type { Color, GameMove } from '../../../../api/src/contract';

export type Draw = 'stalemate' | 'repetition' | 'few-pieces' | 'fifty-moves';

/** A game that is being played. The rules come from chess.js, which also remembers the positions that were on the board before. */
export class GameBoard {
  readonly moves: GameMove[] = [];
  private readonly chess: Chess;

  /** `fen` is the position where `moves` begin, if it is not the normal starting position. */
  constructor(moves: string[], fen?: string) {
    this.chess = new Chess(fen);
    for (const uci of moves) this.play(uci);
  }

  get fen(): string {
    return this.chess.fen();
  }

  get toMove(): Color {
    return colorOf(this.chess.turn());
  }

  /** How the rules end the game in the position on the board. Undefined if it goes on. */
  get end(): 'mate' | Draw | undefined {
    const { chess } = this;
    if (chess.isCheckmate()) return 'mate';
    if (chess.isStalemate()) return 'stalemate';
    if (chess.isInsufficientMaterial()) return 'few-pieces';
    if (chess.isThreefoldRepetition()) return 'repetition';
    return chess.isDrawByFiftyMoves() ? 'fifty-moves' : undefined;
  }

  /** Undefined if the move is not possible */
  play(uci: string): GameMove | undefined {
    const move = this.attempt(uci);
    if (!move) return undefined;
    const { san, lan, before, after, color } = move;
    const played = {
      ply: this.moves.length + 1,
      color: colorOf(color),
      san,
      uci: lan,
      before,
      after,
    };
    this.moves.push(played);
    return played;
  }

  /** From here on, a position that was on the board before counts as a new one. The moves keep their places in the list. */
  beginAnew(): void {
    this.chess.load(this.fen);
  }

  takeBack(): void {
    this.chess.undo();
    this.moves.pop();
  }

  /** chess.js throws if a move is not legal. */
  private attempt(uci: string): Move | undefined {
    try {
      return this.chess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.slice(4) || undefined,
      });
    } catch {
      return undefined;
    }
  }
}

const colorOf = (letter: 'w' | 'b'): Color => (letter === 'w' ? 'white' : 'black');
