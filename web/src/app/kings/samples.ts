// Made-up games and kings for the tests.
import { explainWithoutAi, findFacts, fromMoves } from '../../../../api/src/chess';
import type { Evaluation } from '../../../../api/src/contract';
import type { PlayedGame } from '../games/game';
import type { TurningPoint } from '../rescue/turning-point';
import type { KeptKing } from './memory';
import { pack } from './pack';

/** White takes a pawn instead of giving checkmate, and loses the queen. */
const MISSED_MATE = 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5e5 c6e5'.split(' ');

/** White has lost the game above. */
export const lostGame = (id: string, changes: Partial<PlayedGame> = {}): PlayedGame => ({
  id,
  from: 'lichess',
  side: 'white',
  opponent: 'RookieRon',
  opponentRating: 1420,
  moves: MISSED_MATE,
  result: 'lost',
  ending: 'resigned',
  ...changes,
});

const best: Evaluation = { score: { mate: 1 }, line: ['h5f7'], depth: 16 };
const answer: Evaluation = { score: { cp: -874 }, line: ['c6e5', 'd2d3'], depth: 16 };
const [ply, chanceBefore, chanceAfter] = [7, 100, 4];
const moment = { ply, mark: '??', chanceBefore, chanceAfter } as const;
const facts = findFacts(fromMoves(MISSED_MATE), moment, answer, best);

/** 4. Qxe5+, although the queen could give checkmate */
export const missedMate: TurningPoint = {
  ply,
  kind: 'winning',
  chanceBefore,
  chanceAfter,
  best,
  facts,
  words: explainWithoutAi(facts),
};

/** A king that the engine has looked at */
export const keptKing = (id: string, changes: Partial<KeptKing> = {}): KeptKing => ({
  game: lostGame(id),
  look: 'ready',
  point: pack(missedMate),
  topic: 'missed-mate',
  remembered: 0,
  date: 0,
  ...changes,
});
