import { describeMove, fromMoves } from '../../src/chess';
import type { Engine } from '../../../web/src/app/engine/engine';
import type { PlayedGame } from '../../../web/src/app/games/game';
import { Rescue } from '../../../web/src/app/rescue/rescue';
import { Stockfish } from '../../../web/src/app/rescue/stockfish';
import type { TurningPoint } from '../../../web/src/app/rescue/turning-point';

export interface Tryout {
  /** mate, gave-up or held. Undefined if the king was still lying after many moves. */
  ending?: string;
  /** The moves of both sides, the first one from the visitor */
  line: string[];
  /** So many moves of the visitor */
  moves: number;
}

const MOST_MOVES = 9;

/** Plays the rescue as the website does. The visitor asks for help before every move, so this is the shortest way back. */
export async function tryOut({ side, moves }: PlayedGame, { ply, best }: TurningPoint, engine: Engine): Promise<Tryout> {
  const { before: fen, uci: gameMove } = fromMoves(moves).moves[ply - 1];
  const rescue = new Rescue({ fen, side, best, gameMove, moves: moves.slice(0, ply - 1) }, new Stockfish(engine));
  const line: string[] = [];
  let count = 0;
  while (rescue.state().phase === 'your-move' && count < MOST_MOVES) {
    const { fen: position } = rescue.state();
    for (let level = 0; level < 3; level++) rescue.askForHelp();
    const { uci = '' } = rescue.state().help ?? {};
    await rescue.play(uci);
    const { phase, lastMove, problem } = rescue.state();
    if (problem) throw new Error(problem);
    const { san, after } = describeMove(position, uci);
    line.push(san, ...(phase === 'your-move' && lastMove ? [describeMove(after, lastMove).san] : []));
    count++;
  }
  const { ending } = rescue.state();
  rescue.close();
  return { ending: ending?.kind, line, moves: count };
}
