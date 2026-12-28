import { TestBed } from '@angular/core/testing';
import type { Evaluation } from '../../../../api/src/contract';
import type { CompareOptions, SearchOptions } from '../engine/engine';
import { SharedEngine } from '../engine/shared-engine';
import { Stockfish } from './stockfish';

/** Black to move. White has just attacked the queen on d5. */
const FEN = 'rnb1kbnr/ppp1pppp/8/3q4/8/2N5/PPPP1PPP/R1BQKBNR b KQkq - 1 3';
const line = (uci: string, cp: number): Evaluation => ({ score: { cp }, line: [uci], depth: 1 });

describe('the opponent with Stockfish', () => {
  /** What looks good to a person, and what the engine says about the position after each move. From White's side. */
  let seen: Evaluation[];
  let after: Record<string, number>;
  let compared: CompareOptions[];
  let looks: SearchOptions[];
  let stockfish: Stockfish;

  beforeEach(() => {
    vi.useFakeTimers();
    // Whatever looks best is played.
    vi.spyOn(Math, 'random').mockReturnValue(0);
    [seen, after, compared, looks] = [[line('d5a5', 30), line('d5d8', 40)], {}, [], []];
    const engine: Pick<SharedEngine, 'compare' | 'evaluate'> = {
      compare: async (_, options) => {
        compared.push(options);
        return seen;
      },
      evaluate: async (fen, options) => {
        looks.push(options);
        if (fen === FEN) return line('d5e6', 30);
        const [move] = Object.keys(after).filter((uci) => fen.startsWith(placementAfter(uci)));
        return line('a2a3', after[move] ?? 30);
      },
    };
    TestBed.overrideProvider(SharedEngine, { useValue: engine });
    stockfish = TestBed.inject(Stockfish);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  /** Where the pieces stand after a move of the queen */
  const placementAfter = (uci: string) =>
    ({
      d5a5: 'rnb1kbnr/ppp1pppp/8/q7/8/2N5',
      d5d8: 'rnbqkbnr/ppp1pppp/8/8/8/2N5',
    })[uci]!;

  const reply = async (rating: number, positions?: string[]) => {
    const answer = stockfish.reply(FEN, { rating, rescue: positions && { positions } });
    await vi.runAllTimersAsync();
    return answer;
  };

  it('looks only as far ahead as a person of this rating, and forgets what the strong engine has found', async () => {
    await reply(400);
    await reply(2000);
    const [beginner, expert] = compared;
    expect(beginner).toMatchObject({ depth: 1, isFresh: true });
    expect(expert.depth).toBeGreaterThan(beginner.depth);
    expect(beginner.lines).toBeGreaterThan(40);
  });

  it('plays what looks good to him in a match, whatever it costs', async () => {
    after = { d5a5: 900 };
    expect(await reply(1000)).toBe('d5a5');
    expect(looks).toEqual([]);
  });

  it('knows how to end a match that is won, also as a beginner', async () => {
    seen = [line('d5a5', -600), line('d5d8', -400)];
    await reply(400);
    expect(compared.map(({ depth }) => depth)).toEqual([1]);
    seen = [line('d5a5', -1300), line('d5d8', -400)];
    await reply(400);
    expect(compared.map(({ depth }) => depth)).toEqual([1, 1, 8]);
  });

  it('stays as strong as the visitor in a rescue, also when it is winning', async () => {
    seen = [line('d5a5', -1300), line('d5d8', -400)];
    await reply(400, []);
    expect(compared.map(({ depth }) => depth)).toEqual([1]);
  });

  it('does not lose at once in a rescue', async () => {
    after = { d5a5: 900 };
    expect(await reply(1000, [])).toBe('d5d8');
    after = { d5a5: 150 };
    expect(await reply(1000, [])).toBe('d5a5');
  });

  it('does not go back to a position that was on the board before', async () => {
    const before = 'rnb1kbnr/ppp1pppp/8/q7/8/2N5/PPPP1PPP/R1BQKBNR w KQkq - 6 9';
    expect(await reply(1000, [before])).toBe('d5d8');
  });

  it('does not punish a move that was called good, if the engine had overlooked something', async () => {
    after = { d5a5: -700 };
    expect(await reply(1000, [])).toBe('d5d8');
  });

  it('plays the one that comes nearest if no move is fair', async () => {
    after = { d5a5: 900, d5d8: 700 };
    expect(await reply(1000, [])).toBe('d5d8');
    after = { d5a5: -900, d5d8: -400 };
    expect(await reply(1000, [])).toBe('d5d8');
  });

  it('repeats a position if there is nothing else', async () => {
    seen = [line('d5a5', 30)];
    const before = 'rnb1kbnr/ppp1pppp/8/q7/8/2N5/PPPP1PPP/R1BQKBNR w KQkq - 6 9';
    expect(await reply(1000, [before])).toBe('d5a5');
  });

  it('takes a moment to answer', async () => {
    let hasAnswered = false;
    void stockfish.reply(FEN, { rating: 1000 }).then(() => (hasAnswered = true));
    await vi.advanceTimersByTimeAsync(200);
    expect(hasAnswered).toBe(false);
    await vi.advanceTimersByTimeAsync(100);
    expect(hasAnswered).toBe(true);
  });
});
