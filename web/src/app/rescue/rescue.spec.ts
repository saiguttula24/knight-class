import type { Evaluation } from '../../../../api/src/contract';
import { EngineError } from '../engine/engine';
import { GameBoard } from './game-board';
import { Rescue, type RescueStart } from './rescue';
import type { ReplyOptions, RescueEngine } from './rescue-engine';

const score = (cp: number, line = ''): Evaluation => ({
  score: { cp },
  line: line.split(' ').filter(Boolean),
  depth: 16,
});
const mateIn = (moves: number, line: string): Evaluation => ({
  score: { mate: moves },
  line: line.split(' '),
  depth: 16,
});
const fenAfter = (moves: string) => new GameBoard(moves.split(' ')).fen;

/** While the visitor thinks, the engine looks at the position as deeply as this. */
const LONG = 20;

/** Knows only what a test tells it. All other positions are worth `usual`. */
class MadeUpEngine implements RescueEngine {
  usual = 0;
  longLook?: Evaluation;
  replies: string[] = [];
  failure?: Error;
  readonly looks: { depth: number; signal?: AbortSignal }[] = [];
  readonly asked: ReplyOptions[] = [];
  private readonly known = new Map<string, Evaluation[]>();

  /** What it says about a position at the first look, and at the ones after that */
  tell(fen: string, ...evaluations: Evaluation[]): void {
    this.known.set(fen, evaluations);
  }

  look = async (fen: string, { depth, signal }: { depth: number; signal?: AbortSignal }) => {
    this.looks.push({ depth, signal });
    if (depth === LONG) return this.longLook ?? new Promise<Evaluation>(() => {});
    if (this.failure) throw this.failure;
    const evaluations = this.known.get(fen) ?? [];
    return (evaluations.length > 1 ? evaluations.shift() : evaluations[0]) ?? score(this.usual);
  };

  async reply(_: string, options: ReplyOptions): Promise<string> {
    this.asked.push(options);
    if (this.failure) throw this.failure;
    return this.replies.shift() ?? new Promise<string>(() => {});
  }
}

const OPENING = 'e2e4 e7e5 g1f3 b8c6';
/** Quiet moves for both sides that are possible in this order */
const MOVES = ['a2a3', 'b2b3', 'c2c3', 'd2d3', 'g2g3', 'h2h3'];
const REPLIES = ['a7a6', 'b7b6', 'd7d6', 'g7g6', 'h7h6', 'h6h5'];

describe('a rescue', () => {
  let engine: MadeUpEngine;

  beforeEach(() => {
    engine = new MadeUpEngine();
    engine.replies = [...REPLIES];
  });

  const begin = (changes: Partial<RescueStart> = {}) => {
    const best = score(20, 'f1b5 a7a6');
    return new Rescue({ fen: fenAfter(OPENING), side: 'white', best, ...changes }, engine);
  };
  const playAll = async (rescue: Rescue, moves: string[]) => {
    for (const move of moves) await rescue.play(move);
    return rescue.state();
  };

  it('waits for the visitor, who sees how many steps there are', () => {
    const { phase, fen, good, goal, chance } = begin().state();
    expect([phase, fen, good, goal]).toEqual(['your-move', fenAfter(OPENING), 0, 6]);
    expect(chance).toBeCloseTo(51.8, 1);
    expect(begin({ best: score(400, 'f1b5') }).state().goal).toBe(3);
    expect(begin({ goal: 1 }).state().goal).toBe(1);
  });

  it('shows the last move of the game if it knows the game', () => {
    expect(begin({ moves: OPENING.split(' ') }).state().lastMove).toBe('b8c6');
    expect(begin().state().lastMove).toBeUndefined();
  });

  describe('after a good move', () => {
    it('checks it, lets the opponent answer and fills a step', async () => {
      const rescue = begin();
      const playing = rescue.play('d2d3');
      expect(rescue.state()).toMatchObject({ phase: 'checking', lastMove: 'd2d3', good: 0 });
      await playing;
      expect(rescue.state()).toMatchObject({
        phase: 'your-move',
        fen: fenAfter(`${OPENING} d2d3 a7a6`),
        lastMove: 'a7a6',
        good: 1,
        praise: 'good',
        chance: 50,
      });
    });

    it('shows the own move and the praise until the opponent has answered', async () => {
      engine.replies = [];
      const rescue = begin();
      void rescue.play('f1b5');
      await vi.waitFor(() => expect(rescue.state().phase).toBe('answering'));
      expect(rescue.state()).toMatchObject({ lastMove: 'f1b5', praise: 'best', good: 1 });
    });

    it('tells the opponent his rating and which positions were on the board', async () => {
      const rescue = begin({ opponentRating: 1420 });
      await rescue.play('d2d3');
      expect(engine.asked[0]).toMatchObject({ rating: 1420 });
      expect(engine.asked[0].rescue?.positions).toEqual([
        fenAfter(OPENING),
        fenAfter(`${OPENING} d2d3`),
      ]);
    });

    it('needs no search for the best move', async () => {
      const rescue = begin();
      engine.replies = [];
      void rescue.play('f1b5');
      await vi.waitFor(() => expect(engine.asked).toHaveLength(1));
      expect(engine.looks.filter(({ depth }) => depth !== LONG)).toEqual([]);
    });
  });

  describe('after a bad move', () => {
    const losesKnight = () => engine.tell(fenAfter(`${OPENING} f3g5`), score(-300, 'd8g5'));

    it('stops, shows the answer on the board and says what it costs', async () => {
      losesKnight();
      const rescue = begin();
      await rescue.play('f3g5');
      const { stop, ...state } = rescue.state();
      expect(state).toMatchObject({
        phase: 'stopped',
        fen: fenAfter(`${OPENING} f3g5 d8g5`),
        lastMove: 'd8g5',
        good: 0,
      });
      expect(state.chance).toBeLessThan(30);
      expect(stop).toMatchObject({ san: 'Ng5', uci: 'f3g5', isFromGame: false });
      expect(stop?.answer.moves.map(({ san }) => san)).toEqual(['Ng5', 'Qxg5']);
      expect(stop?.text).toBe('Black takes your knight on g5.');
    });

    it('speaks to a visitor with Black as well', async () => {
      const moves = `${OPENING} f1c4`;
      engine.tell(fenAfter(`${moves} d8g5`), score(900, 'f3g5'));
      const rescue = begin({ fen: fenAfter(moves), side: 'black', best: score(30, 'g8f6 d2d3') });
      expect(rescue.state().chance).toBeLessThan(50);
      await rescue.play('d8g5');
      expect(rescue.state().stop?.text).toBe('White takes your queen on g5.');
      expect(rescue.state().chance).toBeLessThan(5);
    });

    it('gives the position back', async () => {
      losesKnight();
      const rescue = begin();
      const before = rescue.state();
      await rescue.play('f3g5');
      rescue.takeBack();
      expect(rescue.state()).toEqual(before);
    });

    it('takes the move back by itself when the visitor plays another one', async () => {
      losesKnight();
      const rescue = begin();
      await playAll(rescue, ['f3g5', 'd2d3']);
      const { phase, good, stop, fen } = rescue.state();
      expect([phase, good, stop]).toEqual(['your-move', 1, undefined]);
      expect(fen).toBe(fenAfter(`${OPENING} d2d3 a7a6`));
    });

    it('looks again if the move was only a little too bad for a first look', async () => {
      engine.tell(fenAfter(`${OPENING} a2a3`), score(-100, 'g8f6'), score(0, 'g8f6'));
      engine.tell(fenAfter(`${OPENING} h2h3`), score(-100, 'g8f6'));
      expect(await playAll(begin(), ['a2a3'])).toMatchObject({ phase: 'your-move', good: 1 });
      expect(await playAll(begin(), ['h2h3'])).toMatchObject({ phase: 'stopped' });
    });

    it('never takes the move that lost the game for a good one', async () => {
      engine.tell(fenAfter(`${OPENING} d2d3`), score(-50, 'g8f6'));
      expect(await playAll(begin(), ['d2d3'])).toMatchObject({ phase: 'your-move' });
      const again = await playAll(begin({ gameMove: 'd2d3' }), ['d2d3']);
      expect(again).toMatchObject({ phase: 'stopped', stop: { isFromGame: true } });
    });

    it('does not let many small slips add up to a win that is gone', async () => {
      const rescue = begin({ best: score(400, 'f1b5') });
      engine.usual = 320;
      expect(await playAll(rescue, ['a2a3'])).toMatchObject({ phase: 'your-move', good: 1 });
      engine.tell(fenAfter(`${OPENING} a2a3 a7a6 b2b3`), score(260, 'g8f6'));
      expect(await playAll(rescue, ['b2b3'])).toMatchObject({ phase: 'stopped' });
    });
  });

  describe('is won back', () => {
    it('with checkmate, at any time', async () => {
      const moves = 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6';
      const rescue = begin({ fen: fenAfter(moves), best: mateIn(1, 'h5f7'), goal: 1 });
      await rescue.play('h5f7');
      expect(rescue.state()).toMatchObject({
        phase: 'won-back',
        ending: { kind: 'mate', clean: true },
        good: 1,
        goal: 1,
        chance: 100,
      });
    });

    it('when the opponent gives up, after three good moves', async () => {
      engine.usual = 900;
      const rescue = begin({ best: score(400, 'f1b5') });
      expect(await playAll(rescue, MOVES.slice(0, 2))).toMatchObject({ good: 2, goal: 3 });
      const { phase, ending, good, lastMove } = await playAll(rescue, MOVES.slice(2, 3));
      expect([phase, ending, good]).toEqual(['won-back', { kind: 'gave-up', clean: true }, 3]);
      expect(lastMove).toBe('c2c3');
    });

    it('when the last step is filled, and not before', async () => {
      engine.usual = 500;
      const rescue = begin({ best: score(400, 'f1b5') });
      expect(await playAll(rescue, MOVES.slice(0, 4))).toMatchObject({ good: 2, goal: 3 });
      engine.usual = 900;
      expect(await playAll(rescue, MOVES.slice(4, 5))).toMatchObject({
        phase: 'won-back',
        good: 3,
      });
    });

    it('with checkmate and not before, if that is only a move away', async () => {
      const moves = 'e2e4 e7e5 d1h5 b8c6';
      engine.replies = ['g8f6'];
      engine.tell(fenAfter(`${moves} f1c4`), mateIn(1, 'g8f6 h5f7'));
      const rescue = begin({ fen: fenAfter(moves), best: score(900, 'b1c3'), goal: 1 });
      expect(await playAll(rescue, ['f1c4'])).toMatchObject({ phase: 'your-move', good: 0 });
      expect(await playAll(rescue, ['h5f7'])).toMatchObject({ ending: { kind: 'mate' }, good: 1 });
    });

    it('when an open position was held for six moves', async () => {
      const rescue = begin();
      const before = await playAll(rescue, MOVES.slice(0, 5));
      expect(before).toMatchObject({ phase: 'your-move', good: 5, goal: 6 });
      const after = await playAll(rescue, MOVES.slice(5));
      expect(after).toMatchObject({ phase: 'won-back', ending: { kind: 'held' }, good: 6 });
    });

    it('but not clean, if a move was taken back or the visitor had help', async () => {
      const start = { fen: '7k/8/6K1/8/8/8/8/5Q2 w - - 0 1', best: mateIn(1, 'f1f8') };
      const helped = begin(start);
      helped.askForHelp();
      await helped.play('f1f8');
      expect(helped.state().ending).toEqual({ kind: 'mate', clean: false });
      const tried = begin(start);
      await playAll(tried, ['f1f7', 'f1f8']);
      expect(tried.state().ending).toEqual({ kind: 'mate', clean: false });
    });
  });

  describe('when the rules end the game in a draw', () => {
    it('stops a stalemate if there was more to get', async () => {
      const fen = '7k/8/6K1/8/8/8/8/5Q2 w - - 0 1';
      const rescue = begin({ fen, best: mateIn(1, 'f1f8') });
      const { phase, stop, chance } = await playAll(rescue, ['f1f7']);
      expect([phase, chance]).toEqual(['stopped', 50]);
      expect(stop?.text).toBe('The game is a draw now, because Black has no legal move left.');
      expect(stop?.answer.moves.map(({ san }) => san)).toEqual(['Qf7']);
    });

    describe('because a position is on the board for the third time', () => {
      const shuffle = 'g1f3 g8f6 f3g1 f6g8'.split(' ');
      /** The knight comes back to f3, and then both knights go home and out again until it is there for the third time. */
      const repeat = async (last: Evaluation) => {
        const before = 'g1f3 a7a6 f3e5 a6a5';
        const moves = 'e5f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8 g1f3'.split(' ');
        engine.usual = 300;
        engine.replies = moves.filter((_, index) => index % 2 === 1);
        engine.tell(fenAfter([before, ...moves.slice(0, -1)].join(' ')), last);
        const rescue = begin({ fen: fenAfter(before), best: score(300) });
        const own = moves.filter((_, index) => index % 2 === 0);
        return playAll(rescue, own);
      };

      it('stops the move if there was more to get', async () => {
        const { phase, stop } = await repeat(score(300, 'd2d4'));
        expect(phase).toBe('stopped');
        expect(stop?.text).toMatch(/on the board for the third time\.$/);
      });

      it('takes it if the engine finds nothing better, because nobody may get stuck', async () => {
        expect(await repeat(score(300, 'g1f3'))).toMatchObject({ ending: { kind: 'held' } });
      });

      it('but does not count what was on the board in the lost game', async () => {
        const moves = [...shuffle, 'g1f3', 'g8f6'];
        const rescue = begin({ moves, fen: fenAfter(moves.join(' ')), best: score(300, 'd2d4') });
        engine.usual = 300;
        engine.replies = ['f6g8'];
        expect(await playAll(rescue, ['f3g1'])).toMatchObject({ phase: 'your-move', good: 1 });
      });
    });

    it('is saved if a draw was all that was left', async () => {
      const start = { fen: '8/8/8/3k4/8/2p5/1B6/7K w - - 0 1', best: score(0, 'b2c3') };
      expect(await playAll(begin(start), ['b2c3'])).toMatchObject({
        phase: 'won-back',
        ending: { kind: 'held' },
        good: 6,
      });
    });

    it('is saved as well if the opponent takes the last piece', async () => {
      const start = { fen: '8/8/8/8/1p6/2k5/8/B6K w - - 0 1', best: score(0, 'h1g1') };
      engine.replies = ['c3b3'];
      const rescue = begin(start);
      await rescue.play('a1c3');
      expect(rescue.state().phase).not.toBe('stopped');
    });
  });

  describe('gives help when the visitor asks', () => {
    it('first in words, then the piece, then the move', () => {
      const rescue = begin();
      rescue.askForHelp();
      expect(rescue.state().help).toMatchObject({ level: 1 });
      expect(rescue.state().help?.text).toContain('?');
      expect(rescue.state().help?.text).not.toMatch(/Bb5|b5|f1/);
      rescue.askForHelp();
      expect(rescue.state().help).toEqual({
        level: 2,
        square: 'f1',
        text: 'Look at your bishop on f1.',
      });
      rescue.askForHelp();
      rescue.askForHelp();
      expect(rescue.state().help).toEqual({
        level: 3,
        square: 'f1',
        uci: 'f1b5',
        text: 'Play Bb5. The bishop goes to b5. It brings a new piece into the game.',
      });
    });

    it('for one position only', async () => {
      const rescue = begin();
      rescue.askForHelp();
      await rescue.play('f1b5');
      expect(rescue.state()).toMatchObject({ phase: 'your-move', good: 1, help: undefined });
    });

    it('and keeps it after a move that was stopped', async () => {
      engine.tell(fenAfter(`${OPENING} f3g5`), score(-300, 'd8g5'));
      const rescue = begin();
      rescue.askForHelp();
      expect((await playAll(rescue, ['f3g5'])).help).toBeUndefined();
      rescue.askForHelp();
      expect(rescue.state()).toMatchObject({ phase: 'your-move', help: { level: 2 } });
    });

    it('and does not change its mind after that', () => {
      const rescue = begin();
      expect(engine.looks[0].signal?.aborted).toBe(false);
      rescue.askForHelp();
      expect(engine.looks[0].signal?.aborted).toBe(true);
    });
  });

  it('uses the time while the visitor thinks to look longer at the position', async () => {
    engine.longLook = score(300, 'f1b5');
    const rescue = begin();
    await vi.waitFor(() => expect(rescue.state().chance).toBeGreaterThan(74));
    expect(await playAll(rescue, ['a2a3'])).toMatchObject({ phase: 'stopped' });
  });

  it('takes no moves that are not possible, and none while it is not the turn of the visitor', async () => {
    engine.replies = [];
    const rescue = begin();
    await rescue.play('f1f7');
    expect(rescue.state()).toMatchObject({ phase: 'your-move', fen: fenAfter(OPENING) });
    void rescue.play('d2d3');
    await rescue.play('a2a3');
    rescue.takeBack();
    rescue.askForHelp();
    await vi.waitFor(() => expect(rescue.state().phase).toBe('answering'));
    expect(rescue.state()).toMatchObject({ lastMove: 'd2d3', good: 1 });
  });

  describe('ends kindly if the game was too hard', () => {
    const expectTheEnd = async (rescue: Rescue) => {
      const state = rescue.state();
      expect([state.phase, state.ending]).toEqual(['answering', undefined]);
      expect(state.tooHard).toMatch(/^Your moves were good, but .+\.$/);
      await playAll(rescue, MOVES);
      rescue.askForHelp();
      expect(rescue.state()).toBe(state);
    };

    it('because the answer to a good move is too strong', async () => {
      const rescue = begin();
      engine.tell(fenAfter(`${OPENING} a2a3 a7a6`), score(-600, 'd2d3'));
      expect(await playAll(rescue, ['a2a3'])).toMatchObject({ lastMove: 'a7a6', good: 1 });
      await expectTheEnd(rescue);
    });

    it('because the engine has seen more while the visitor was thinking, and even the best move loses', async () => {
      engine.longLook = mateIn(-1, 'f1b5 d8h4');
      const rescue = begin();
      await vi.waitFor(() => expect(rescue.state().chance).toBe(0));
      expect(await playAll(rescue, ['f1b5'])).toMatchObject({ lastMove: 'f1b5', praise: 'best' });
      await expectTheEnd(rescue);
    });

    it('because the opponent gives a checkmate that the engine has overlooked', async () => {
      const moves = 'f2f3 e7e5';
      engine.replies = ['d8h4'];
      const rescue = begin({ fen: fenAfter(moves), best: score(-70, 'e2e4') });
      expect(await playAll(rescue, ['g2g4'])).toMatchObject({ lastMove: 'd8h4', chance: 0 });
      await expectTheEnd(rescue);
    });
  });

  it('gives the position back with a sentence if the engine does not work', async () => {
    const rescue = begin();
    engine.failure = new EngineError('The chess engine stopped working.');
    for (const move of ['a2a3', 'f1b5']) {
      expect(await playAll(rescue, [move])).toMatchObject({
        phase: 'your-move',
        fen: fenAfter(OPENING),
        good: 0,
        problem: 'The chess engine stopped working.',
      });
    }
    engine.failure = undefined;
    const { good, problem } = await playAll(rescue, ['f1b5']);
    expect([good, problem]).toEqual([1, undefined]);
  });

  it('stops all work of the engine when it is closed', async () => {
    engine.replies = [];
    const rescue = begin();
    void rescue.play('d2d3');
    await vi.waitFor(() => expect(engine.asked).toHaveLength(1));
    rescue.close();
    expect(engine.asked[0].signal?.aborted).toBe(true);
    expect(engine.looks.every(({ signal }) => signal?.aborted)).toBe(true);
  });

  it('does not change any more after it was closed', async () => {
    const rescue = begin();
    const playing = rescue.play('d2d3');
    rescue.close();
    await playing;
    const { phase, problem } = rescue.state();
    expect([phase, problem]).toEqual(['checking', undefined]);
  });
});
