import { Chess } from 'chess.js';
import { boardOf, type Board } from '../../../../../api/src/chess/board';
import type { Evaluation } from '../../../../../api/src/contract';
import type { Compare } from '../contract';
import { createOpponent } from '.';
import { stepOf } from './options';
import { FORK, OTHER } from './samples';

const [C6, E6, D4, D5] = [42, 44, 27, 35];
/** The pawn on d4 can go to d5 and attack two pieces. */
const isForked = (board: Board): boolean =>
  board[D4]?.kind === 'p' &&
  !board[D5] &&
  [C6, E6].every((square) => board[square]?.color === 'black' && board[square]?.kind !== 'p');

const FORKING = ['d4d5', 'e6d7', 'd5c6', 'd7c6'];
const evaluate = (cp: number, ...line: string[]): Evaluation => ({ score: { cp }, line, depth: 8 });

/**
 * A stand-in for the engine that knows a single trick: the pawn that goes to d5 and forks c6 and e6. The pupil likes to
 * move bishops, and everything else is equal.
 */
const oneTrick: Compare = (fen, { lines }) => {
  const chess = new Chess(fen);
  const moves = chess.moves({ verbose: true });
  const seen =
    chess.turn() === 'w'
      ? moves.map(({ lan, piece }) =>
          lan === FORKING[0] && isForked(boardOf(fen))
            ? evaluate(400, ...FORKING)
            : evaluate(piece === 'b' ? 20 : -400, lan),
        )
      : moves.map(({ lan, after }) =>
          isForked(boardOf(after)) ? evaluate(400, lan, ...FORKING) : evaluate(20, lan),
        );
  const sign = chess.turn() === 'w' ? -1 : 1;
  return Promise.resolve(seen.sort((a, b) => sign * (cp(a) - cp(b))).slice(0, lines));
};
const cp = ({ score }: Evaluation): number => ('cp' in score ? score.cp : 0);

function startAt(moves: string) {
  const chess = new Chess();
  for (const move of moves.split(' ')) chess.move(move);
  return chess;
}

describe('the opponent that plays to teach', () => {
  // The clock goes on a little whenever the search looks at it. So a slow computer finds the same moves as a fast one.
  beforeEach(() => {
    let time = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => (time += 10));
  });
  afterEach(() => void vi.restoreAllMocks());

  it('begins with an opening for the pattern', () => {
    const start = createOpponent(oneTrick, () => 0).begin('pin');
    expect(new Chess(start.fen).turn()).toBe('w');
  });

  it('waits with its first two moves, follows its plan, and then gives the chance', async () => {
    const opponent = createOpponent(oneTrick, () => 0.5);
    opponent.begin('fork');
    const chess = startAt('e4 Nc6 d4 d6 Nf3 Nf6 Nc3 g6 Be3');

    const first = await opponent.reply(chess.fen());
    expect(first.chance).toBeUndefined();
    expect(first.thought).toMatchObject({ plan: { from: 'd4', to: 'd5' } });
    expect(first.thought.hope).toBeGreaterThan(50);
    expect(first.thought.text).toContain(
      'I want your pawn on d5, where it attacks my bishop and my knight.',
    );

    chess.move(first.uci);
    chess.move('Be2');
    const second = await opponent.reply(chess.fen());
    expect(second.chance).toBeUndefined();
    expect(second.thought.text).toContain('I still want your pawn on d5.');

    chess.move(second.uci);
    chess.move('Bd3');
    const third = await opponent.reply(chess.fen());
    expect(third.thought).toMatchObject({ kind: 'offer', hope: 100 });
    expect(third.chance).toMatchObject({ pattern: 'fork', uci: 'd4d5', san: 'd5' });
    expect(third.chance?.fen).toBe(stepOf(chess.fen(), third.uci).move.after);
  }, 15_000);

  it('lets a free queen go, because the game should stay level', async () => {
    /** The queen on h5 has gone too far: the pawn on g6 can take it. */
    const fen = 'r1bqkb1r/pppppp1p/2n2np1/7Q/4P3/2N5/PPPP1PPP/R1B1KBNR b KQkq - 0 4';
    const greedy: Compare = async (position, options) => {
      const seen = await oneTrick(position, options);
      if (position !== fen) return seen;
      const others = seen.filter(({ line }) => !line[0].endsWith('h5'));
      return [{ score: { cp: -900 }, line: ['g6h5'], depth: 8 }, ...others];
    };
    const opponent = createOpponent(greedy, () => 0.5);
    opponent.begin('fork');
    const { uci, thought } = await opponent.reply(fen);
    expect(uci).not.toBe('g6h5');
    expect(thought.text).toContain('I could have taken your queen on h5.');
  }, 15_000);
});

describe('the judge', () => {
  const chance = {
    pattern: 'fork' as const,
    fen: FORK.fen,
    uci: 'd4d5',
    san: 'd5',
    links: [],
    text: '',
    hints: ['', ''] as [string, string],
  };
  /** What the position is worth for the pupil after each move */
  const judge = (after: Evaluation) => {
    const compare: Compare = (fen) => Promise.resolve([fen === FORK.fen ? FORK.best : after]);
    return createOpponent(compare).judge(chance, OTHER.line[0]);
  };

  it('knows the move at once', async () => {
    const never: Compare = () => Promise.reject(new Error('Nobody has to ask the engine.'));
    expect((await createOpponent(never).judge(chance, 'd4d5')).kind).toBe('seen');
  });

  it('accepts another move that is about as strong', async () => {
    const { kind, text } = await judge({ ...OTHER, score: { cp: 410 }, line: ['e8g8'] });
    expect(kind).toBe('as-good');
    expect(text).toContain('O-O');
  });

  it('says that the chance is gone, and does not say which one', async () => {
    const { kind, text } = await judge({ ...OTHER, line: ['e8g8'] });
    expect(kind).toBe('overlooked');
    expect(text).not.toMatch(/d5|fork/);
  });
});
