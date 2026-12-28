import { TestBed } from '@angular/core/testing';
import { EngineError } from '../engine/engine';
import { SharedEngine } from '../engine/shared-engine';
import type { PlayedGame } from '../games/game';
import type { Compare, ReadOptions, Reply, TeachingOpponent, Verdict } from './contract';
import { type Found, FindGames } from './find-games';
import { PARTS } from './parts';
import { CHANCE, habit, LEAD, OFFER, playedGame, sealed, START } from './samples';
import { Teacher } from './teacher';

describe('the course with the teacher', () => {
  let teacher: Teacher;
  let verdict: Verdict;
  let problem: Error | undefined;
  let found: Found;
  let counted: boolean[];
  let replies: Reply[];
  let timeForAGame: number;

  const wait = (time = 5000) => vi.advanceTimersByTimeAsync(time);
  const step = () => teacher.course().step;
  async function play(uci: string): Promise<void> {
    void teacher.play(uci);
    await wait();
  }
  async function begin(): Promise<void> {
    void teacher.practice();
    await wait();
    await teacher.write();
    teacher.startGame();
  }
  async function reachTheChance(): Promise<void> {
    await begin();
    await play('d2d3');
    await play('f3g5');
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    [verdict, problem, counted, timeForAGame] = [{ kind: 'seen', text: '' }, undefined, [], 0];
    found = { kind: 'games', games: [playedGame()] };
    replies = [LEAD, OFFER, { ...LEAD, uci: 'a7a6' }];
    const opponent: TeachingOpponent = {
      begin: () => START,
      reply: async () => {
        if (problem) throw problem;
        return replies.shift()!;
      },
      judge: async (chance, uci) => (uci === chance.uci ? { kind: 'seen', text: '' } : verdict),
    };
    const parts = {
      createOpponent: () => opponent,
      practiceGames: async () => [playedGame({ from: 'ours' })],
      readGames: async (
        games: PlayedGame[],
        _: Compare,
        { onGame, signal }: Required<ReadOptions>,
      ) => {
        for (const game of games) {
          if (problem) throw problem;
          await new Promise((resolve) => setTimeout(resolve, timeForAGame));
          signal.throwIfAborted();
          onGame({ game, line: [50], chances: [] });
        }
      },
      habitsOf: () => [habit()],
      chooseGoal: () => 'fork',
      writeNote: () => sealed().note,
      seal: async () => sealed(),
      NoteBook: class {
        score = () => ({ right: 0, wrong: 0 });
        add = (_: object, wasSeen: boolean) => counted.push(wasSeen);
      },
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: PARTS, useValue: parts },
        { provide: SharedEngine, useValue: { compare: async () => [] } },
        { provide: FindGames, useValue: { of: async () => found, by: async () => found } },
      ],
    });
    teacher = TestBed.inject(Teacher);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('reads the games of somebody who types a name', async () => {
    void teacher.readGamesOf('mira_lund');
    await wait();
    expect(teacher.course()).toMatchObject({
      step: 'reading',
      pupil: 'you',
      result: { goal: 'fork' },
    });
  });

  it('stays at the start and says what to do if there is a problem with the name', async () => {
    found = { kind: 'problem', text: 'Nobody has this name. Check the spelling.' };
    await teacher.readGamesOf('mira_lunt');
    expect(step()).toBe('start');
    expect(teacher.problem()).toBe('Nobody has this name. Check the spelling.');
  });

  it('lets the visitor choose between two players', async () => {
    const players = [
      { site: 'lichess', name: 'Mira' } as const,
      { site: 'chess.com', name: 'mira' } as const,
    ];
    found = { kind: 'choose', players };
    await teacher.readGamesOf('mira');
    expect(teacher.choices()).toEqual(players);
    found = { kind: 'games', games: [playedGame()] };
    void teacher.choose(players[1]);
    await wait();
    expect(step()).toBe('reading');
  });

  it('goes on with the games that are read so far if somebody has seen enough', async () => {
    const ids = ['one', 'two', 'three', 'four'];
    found = { kind: 'games', games: ids.map((id) => playedGame({ id })) };
    timeForAGame = 1000;
    void teacher.readGamesOf('mira_lund');
    await wait(2500);
    expect(teacher.course()).toMatchObject({ step: 'reading', read: [{}, {}] });
    expect(teacher.course()).not.toHaveProperty('result');
    teacher.readNoMore();
    await wait();
    expect(teacher.course()).toMatchObject({ read: [{}, {}], result: { goal: 'fork' } });
  });

  it('begins to read again after the engine has stopped', async () => {
    problem = new EngineError('The chess engine could not be loaded. Check your connection.');
    void teacher.practice();
    await wait();
    expect(teacher.problem()).toMatch(/^The chess engine could not be loaded/);
    problem = undefined;
    teacher.retry();
    await wait();
    expect(teacher.course()).toMatchObject({ read: [{}], result: { goal: 'fork' } });
  });

  it('answers a move only after about the time that a person takes', async () => {
    await begin();
    void teacher.play('d2d3');
    await wait(600);
    expect(teacher.course()).toMatchObject({ step: 'playing', moves: [{ san: 'd3' }] });
    await wait();
    expect(teacher.course()).toMatchObject({ moves: [{ san: 'd3' }, { san: 'Bc5' }] });
  });

  it('does not let anybody move twice', async () => {
    await begin();
    void teacher.play('d2d3');
    void teacher.play('a2a3');
    await wait();
    expect(teacher.course()).toMatchObject({ moves: [{ san: 'd3' }, { san: 'Bc5' }] });
  });

  it('says at once when the pupil has seen the chance', async () => {
    await reachTheChance();
    void teacher.play(CHANCE.uci);
    await wait(50);
    expect(teacher.course()).toMatchObject({ step: 'seen', wasSeen: true });
  });

  it('goes on without a word if another move is as good', async () => {
    verdict = { kind: 'as-good', text: 'O-O is another way.' };
    await reachTheChance();
    await play('d1h5');
    expect(teacher.course()).toMatchObject({ step: 'playing', chance: undefined });
  });

  it('puts an overlooked chance back, takes a second try, and counts only the first one', async () => {
    verdict = { kind: 'overlooked', text: 'After O-O, the chance is gone.' };
    await reachTheChance();
    await play('e1g1');
    expect(step()).toBe('look-again');
    await play('a2a3');
    expect(teacher.course()).toMatchObject({ remark: 'After O-O, the chance is gone.' });
    await play(CHANCE.uci);
    expect(teacher.course()).toMatchObject({ step: 'seen', wasSeen: false });
    teacher.openNote();
    expect(counted).toEqual([false]);
  });

  it('opens the note, explains the game and begins another one', async () => {
    await reachTheChance();
    await play(CHANCE.uci);
    teacher.openNote();
    expect(step()).toBe('opened');
    teacher.explain();
    teacher.walk(1);
    expect(teacher.course()).toMatchObject({ step: 'explained', index: 1 });
    await teacher.playAgain();
    expect(step()).toBe('written');
  });

  it('keeps the position if the engine stops, and goes on from there', async () => {
    await begin();
    problem = new EngineError('The chess engine stopped working. Reload the page and try again.');
    await play('d2d3');
    expect(teacher.problem()).toMatch(/^The chess engine stopped working/);
    expect(teacher.course()).toMatchObject({ step: 'playing', moves: [{ san: 'd3' }] });
    problem = undefined;
    teacher.retry();
    await wait();
    expect(teacher.problem()).toBe('');
    expect(teacher.course()).toMatchObject({ moves: [{ san: 'd3' }, { san: 'Bc5' }] });
  });

  it('forgets a game that was left, also if an answer is on its way', async () => {
    await begin();
    void teacher.play('d2d3');
    teacher.restart();
    await wait();
    expect(step()).toBe('start');
  });
});
