import { TestBed } from '@angular/core/testing';
import { readGame } from '../../../../api/src/chess';
import type { Evaluation } from '../../../../api/src/contract';
import { Analyst } from './analyst';
import { Engine, type SearchOptions } from './engine';

// 3… Nf6 allows mate. The other moves lose nothing.
const GAME = readGame('1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7#');
const BEFORE_BLUNDER = 5;
const EVEN: Evaluation = { score: { cp: 0 }, line: ['a2a3'], depth: 12 };

describe('Analyst', () => {
  let analyst: Analyst;
  let searches: { index: number; depth: number }[];
  let answer: (index: number) => Evaluation;

  beforeEach(() => {
    searches = [];
    answer = (index) =>
      index > BEFORE_BLUNDER ? { ...EVEN, score: { mate: 1 }, line: ['h5f7'] } : EVEN;
    const positions = [GAME.moves[0].before, ...GAME.moves.map(({ after }) => after)];
    vi.spyOn(Engine.prototype, 'evaluate').mockImplementation(
      async (fen: string, { depth, signal }: SearchOptions) => {
        signal?.throwIfAborted();
        const index = positions.indexOf(fen);
        searches.push({ index, depth });
        return { ...answer(index), depth };
      },
    );
    analyst = TestBed.inject(Analyst);
  });
  afterEach(() => vi.restoreAllMocks());

  it('looks at every position first, then closer at the biggest mistake', async () => {
    const heard: number[] = [];
    const evaluations = await analyst.analyze(
      GAME,
      (index) => heard.push(index),
      new AbortController().signal,
    );
    expect(heard).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 5, 6]);
    expect(evaluations.map(({ depth }) => depth)).toEqual([12, 12, 12, 12, 12, 16, 16, 12]);
  });

  it('also checks a move that only a closer look accuses', async () => {
    const isCloser = () => searches.length > GAME.moves.length + 1;
    answer = (index) => {
      if (index > BEFORE_BLUNDER) return { ...EVEN, score: { cp: 900 } };
      return { ...EVEN, score: { cp: index === BEFORE_BLUNDER && isCloser() ? -900 : 0 } };
    };
    await analyst.analyze(GAME, () => {}, new AbortController().signal);
    const closer = searches.filter(({ depth }) => depth === 16).map(({ index }) => index);
    expect(closer).toEqual([5, 6, 4]);
  });

  it('learns from the game what the engine has overlooked', async () => {
    answer = () => EVEN;
    const evaluations = await analyst.analyze(GAME, () => {}, new AbortController().signal);
    expect(evaluations[6]).toMatchObject({ score: { mate: 1 }, line: ['h5f7'] });
    expect(evaluations[BEFORE_BLUNDER]).toMatchObject({ score: { cp: 0 } });
  });

  it('tells how far it is, and clears that at the end', async () => {
    const seen: string[] = [];
    await analyst.analyze(
      GAME,
      () => {
        const { done, total, closer } = analyst.progress()!;
        seen.push(`${done}/${total}${closer ? ' closer' : ''}`);
      },
      new AbortController().signal,
    );
    expect(seen.slice(0, 2)).toEqual(['0/8', '1/8']);
    expect(seen.at(-1)).toBe('8/8 closer');
    expect(analyst.progress()).toBeNull();
  });

  it('stops when it is cancelled', async () => {
    const cancel = new AbortController();
    const run = analyst.analyze(GAME, (index) => index === 2 && cancel.abort(), cancel.signal);
    await expect(run).rejects.toThrow(/abort/i);
    expect(searches).toHaveLength(3);
    expect(analyst.progress()).toBeNull();
  });

  it('keeps the progress of a new analysis when an old one ends', async () => {
    const cancel = new AbortController();
    const old = analyst.analyze(GAME, () => cancel.abort(), cancel.signal);
    const next = analyst.analyze(GAME, () => {}, new AbortController().signal);
    await expect(old).rejects.toThrow(/abort/i);
    expect(analyst.progress()).not.toBeNull();
    await next;
    expect(analyst.progress()).toBeNull();
  });

  describe('a move that a pupil tries', () => {
    const { before } = GAME.moves[BEFORE_BLUNDER];
    const best: Evaluation = { score: { cp: -20 }, line: ['g7g6', 'h5f3', 'g8f6'], depth: 16 };
    const tryWith = (uci: string, score: Evaluation['score'], bestScore = best.score) => {
      vi.mocked(Engine.prototype.evaluate).mockResolvedValue({ score, line: ['h5f7'], depth: 14 });
      return analyst.tryMove(before, uci, { ...best, score: bestScore });
    };

    it('needs no search for the best move', async () => {
      const { isGood, line } = await analyst.tryMove(before, 'g7g6', best);
      expect(isGood).toBe(true);
      expect(line.moves.map(({ san }) => san)).toEqual(['g6', 'Qf3', 'Nf6']);
      expect(searches).toEqual([]);
    });

    it('accepts a move that is nearly as good', async () => {
      expect((await tryWith('d8e7', { cp: 10 })).isGood).toBe(true);
      expect((await tryWith('d8e7', { cp: 60 })).isGood).toBe(false);
    });

    it('shows how a bad move is punished', async () => {
      const { isGood, line } = await tryWith('g8f6', { mate: 1 });
      expect(isGood).toBe(false);
      expect(line.kind).toBe('tried');
      expect(line.moves.map(({ san }) => san)).toEqual(['Nf6', 'Qxf7#']);
      expect(line.chance).toBe(0);
    });

    it('accepts another clear win, even if the best move wins faster', async () => {
      expect((await tryWith('d8e7', { cp: -700 }, { mate: -2 })).isGood).toBe(true);
      expect((await tryWith('d8e7', { cp: -300 }, { mate: -2 })).isGood).toBe(false);
    });
  });
});
