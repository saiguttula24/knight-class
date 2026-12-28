import { inject, Injectable, signal } from '@angular/core';
import { EngineError } from '../engine/engine';
import { SharedEngine } from '../engine/shared-engine';
import type { PlayedGame } from '../games/game';
import type { Player } from '../games/players';
import type { SoundName } from '../sound/scores';
import { Sound } from '../sound/sound';
import type { Compare, Habit, Pupil, ReadGame, TeachingOpponent } from './contract';
import * as step from './course';
import type { Course, Report } from './course';
import { FindGames, type Found } from './find-games';
import { LiveLines } from './live-lines';
import { Pace } from './pace';
import { PARTS } from './parts';

/** Wakes the engine up: 1.8 MB have to arrive before the first real question. */
const FIRST_POSITION = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** Leads through the course: brings the games, asks the engine, and lets the opponent play. */
@Injectable({ providedIn: 'root' })
export class Teacher {
  private readonly engine = inject(SharedEngine);
  private readonly parts = inject(PARTS);
  private readonly find = inject(FindGames);
  private readonly sound = inject(Sound);

  private readonly state = signal<Course>({ step: 'start' });
  readonly course = this.state.asReadonly();
  /** A sentence that says what to do next */
  readonly problem = signal('');
  /** While the chess sites are asked */
  readonly isLooking = signal(false);
  /** Two players with the name that was typed */
  readonly choices = signal<Player[]>([]);
  readonly live = signal(new LiveLines([]));
  /** Which notes were right so far, on this device */
  readonly book = signal(new this.parts.NoteBook('you'));

  private readonly compare: Compare = (fen, options) => this.engine.compare(fen, options);
  private opponent?: TeachingOpponent;
  /** One for the whole visit, so that the first moves of the next game do not stand out either */
  private readonly pace = new Pace();
  private stop = new AbortController();
  private enough = new AbortController();
  /** Does again what a problem has stopped */
  private again = () => {};

  // ------------------------------------------------------------- the pupil

  /** As soon as somebody begins, so that nobody waits later. If it fails, the first real question says why. */
  wakeEngine(): void {
    this.engine.compare(FIRST_POSITION, { lines: 1, depth: 1 }).catch(() => {});
  }

  readGamesOf(typed: string): Promise<void> {
    return this.bring((signal) => this.find.of(typed, signal));
  }

  choose(player: Player): Promise<void> {
    return this.bring((signal) => this.find.by(player, signal));
  }

  async practice(): Promise<void> {
    this.restart();
    this.wakeEngine();
    const { signal } = this.stop;
    try {
      const games = await this.parts.practiceGames();
      if (!signal.aborted) await this.read('practice', games);
    } catch (error) {
      this.problem.set((error as Error).message);
    }
  }

  /** Back to the first screen */
  restart(): void {
    this.stop.abort();
    this.stop = new AbortController();
    this.problem.set('');
    this.choices.set([]);
    this.isLooking.set(false);
    this.state.set({ step: 'start' });
  }

  private async bring(find: (signal: AbortSignal) => Promise<Found>): Promise<void> {
    this.restart();
    this.wakeEngine();
    this.isLooking.set(true);
    const { signal } = this.stop;
    const found = await find(signal).catch((error) => ignoreIf(signal.aborted, error));
    if (signal.aborted || !found) return;
    this.isLooking.set(false);
    if (found.kind === 'problem') this.problem.set(found.text);
    if (found.kind === 'choose') this.choices.set(found.players);
    if (found.kind === 'games') await this.read('you', found.games);
  }

  private read(pupil: Pupil, games: PlayedGame[]): Promise<void> {
    this.book.set(new this.parts.NoteBook(pupil));
    return this.attempt(async (signal) => {
      const live = new LiveLines(games);
      const enough = (this.enough = new AbortController()).signal;
      this.live.set(live);
      this.state.set(step.startReading(pupil, games));
      const options = {
        signal: AbortSignal.any([signal, enough]),
        onGame: (game: ReadGame) => {
          this.update('reading', (course) => step.addGame(course, game));
          const course = this.course();
          if (course.step === 'reading' && step.hasEnough(course)) this.readNoMore();
        },
      };
      await this.parts
        .readGames(games, live.watch(this.compare), options)
        .catch((error) => ignoreIf(enough.aborted, error));
      signal.throwIfAborted();
      this.update('reading', (course) => {
        const habits = this.parts.habitsOf(course.read);
        return step.finishReading(course, habits, this.nextGoal(habits));
      });
    });
  }

  /** For somebody in a hurry: the games that are read so far have to do. */
  readNoMore(): void {
    this.enough.abort();
  }

  /** What the next game is about. Every note that was opened can change it. */
  nextGoal = (habits: Habit[]): step.Goal => this.parts.chooseGoal(habits, this.book());

  // ------------------------------------------------------------- the note

  async write(): Promise<void> {
    const course = this.course();
    if (course.step !== 'reading' || !course.result) return;
    const { pupil, read, result } = course;
    await this.sealNote({ pupil, games: read.length, habits: result.habits }, result.goal);
  }

  private async sealNote(report: Report, pattern: step.Goal): Promise<void> {
    const note = this.parts.writeNote({ ...report, pattern, now: Date.now() });
    const sealed = await this.parts.seal(note);
    this.opponent = this.parts.createOpponent(this.compare);
    this.state.set(step.write(report, sealed, this.opponent.begin(pattern)));
  }

  // ------------------------------------------------------------- the game

  startGame(): void {
    this.update('written', step.beginGame);
  }

  async play(uci: string): Promise<void> {
    const course = this.course();
    if (course.step === 'playing' && step.isPupilToMove(course)) {
      this.state.set(this.heard(step.movePupil(course, uci)));
      await this.attempt((signal) => this.think(signal));
    }
    if (course.step === 'look-again' && step.isPupilToMove(course)) {
      this.state.set(this.heard(step.tryMove(course, uci)));
      await this.attempt((signal) => this.lookAtTry(signal));
    }
  }

  help(): void {
    this.update('look-again', step.helpMore);
  }

  /** The pupil has moved. The answer takes about the same time, whatever it is. */
  private async think(signal: AbortSignal): Promise<void> {
    const began = performance.now();
    const next = await this.findAnswer(signal);
    signal.throwIfAborted();
    if (next.step === 'seen') return this.state.set(next);
    await pause(this.pace.rest(performance.now() - began), signal);
    this.state.set(next.step === 'look-again' ? next : this.heard(next));
  }

  private async findAnswer(signal: AbortSignal): Promise<step.InGame> {
    let course = this.course() as step.Playing;
    const { uci, fen } = course.moves.at(-1)!;
    if (course.chance) {
      const { kind, text } = await this.opponent!.judge(course.chance, uci, signal);
      if (kind === 'seen') return step.see(course, course.chance, text);
      if (kind === 'overlooked') return step.putBack(course, course.chance);
      course = step.goOn(course);
    }
    if (step.isEnd(fen)) return step.giveUp(course);
    return step.answer(course, await this.opponent!.reply(fen, signal));
  }

  private async lookAtTry(signal: AbortSignal): Promise<void> {
    const course = this.course() as step.LookAgain;
    const began = performance.now();
    const { kind, text } = await this.opponent!.judge(course.chance, course.tried!.uci, signal);
    signal.throwIfAborted();
    if (kind === 'seen') return this.state.set(step.see(course, course.chance, text));
    await pause(this.pace.rest(performance.now() - began), signal);
    this.state.set(step.refuse(course, text));
    this.sound.play('stop');
  }

  // ------------------------------------------------------------- after the game

  openNote(): void {
    this.update('seen', (seen) => {
      this.book().add(seen.sealed, seen.wasSeen);
      return step.open(seen);
    });
  }

  explain(): void {
    const course = this.course();
    if (course.step === 'opened' || course.step === 'no-chance')
      this.state.set(step.explain(course));
  }

  walk(by: number): void {
    this.update('explained', (course) => step.walk(course, by));
  }

  /** A new note and a new game about the next thing, for the same pupil */
  async playAgain(): Promise<void> {
    const course = this.course();
    if (!('report' in course)) return;
    this.stop.abort();
    this.stop = new AbortController();
    await this.sealNote(course.report, this.nextGoal(course.report.habits));
  }

  // ------------------------------------------------------------- problems

  retry(): void {
    this.again();
  }

  /** Leaves the page as it is if the engine fails, says so, and can try the same thing once more. */
  private async attempt(task: (signal: AbortSignal) => Promise<void>): Promise<void> {
    const { signal } = this.stop;
    this.problem.set('');
    this.again = () => void this.attempt(task);
    try {
      await task(signal);
    } catch (error) {
      if (signal.aborted) return;
      if (!(error instanceof EngineError)) throw error;
      this.problem.set(error.message);
    }
  }

  /** Changes the course only if it is still at this step. */
  private update<S extends Course['step']>(
    at: S,
    change: (course: Extract<Course, { step: S }>) => Course,
  ): void {
    const course = this.course();
    if (course.step === at) this.state.set(change(course as Extract<Course, { step: S }>));
  }

  /** Every move that lands on the board is a knock of wood. */
  private heard<T extends step.InGame>(course: T): T {
    const move = (course.step === 'look-again' && course.tried) || course.moves.at(-1);
    if (move) this.sound.play(soundOf(move.san));
    return course;
  }
}

const soundOf = (san: string): SoundName =>
  /[+#]$/.test(san) ? 'check' : san.includes('x') ? 'capture' : 'move';

function ignoreIf(isStopped: boolean, error: unknown): undefined {
  if (!isStopped) throw error;
}

const pause = (time: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, time);
    signal.addEventListener('abort', () => (clearTimeout(timer), reject(signal.reason)), {
      once: true,
    });
  });
