import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import type { Habit } from '../contract';
import type { Reading } from '../course';
import { type Point, smoothLine } from '../line';
import { Letter } from '../parts';
import { Teacher } from '../teacher';
import { sayCount, sayGame, sayGoal, sayOthers, sayReading, saySeen } from '../words';

/** Its words keep the place for the real ones while the games are read. */
const UNKNOWN: Habit = { pattern: 'fork', chances: 1, seen: 0 };
/** More lines than this stand in two columns. */
const ONE_COLUMN = 15;
/** With fewer games nobody can speak of a habit. */
const FEW = 4;

/** Every game is a line: the chance to win, move by move. It grows while the engine reads the game. */
@Component({
  selector: 'app-reading',
  imports: [Letter],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './reading.html',
  styleUrl: './reading.css',
})
export class ReadingScreen {
  readonly course = input.required<Reading>();
  protected readonly teacher = inject(Teacher);

  protected readonly title = computed(() =>
    sayReading(this.course().pupil, this.course().games.length),
  );
  protected readonly isDone = computed(() => this.course().result !== undefined);
  protected readonly canStop = computed(() => !this.isDone() && this.course().read.length >= FEW);
  private readonly habit = computed(() => {
    const { result } = this.course();
    return result?.habits.find(({ pattern }) => pattern === result.goal);
  });
  protected readonly count = computed(() => {
    const habit = this.habit();
    return habit && sayCount(habit, this.course().pupil);
  });
  protected readonly goal = computed(() => sayGoal(this.habit() ?? UNKNOWN));
  protected readonly others = computed(() => {
    const { result } = this.course();
    return result ? sayOthers(result.habits, result.goal) : '';
  });
  /** All games while they are read, and at the end only those that were read */
  private readonly games = computed(() => {
    const { games, read, result } = this.course();
    return result ? read.map(({ game }) => game) : games;
  });
  protected readonly columns = computed(() => (this.games().length > ONE_COLUMN ? 2 : 1));
  protected readonly perColumn = computed(() => Math.ceil(this.games().length / this.columns()));
  /** One ply has the same width in every game, so a short game is a short line. */
  protected readonly width = computed(() =>
    Math.max(...this.games().map(({ moves }) => moves.length)),
  );
  /** On a phone there is no room for all the names, so the one that counts stands above the lines. */
  protected readonly current = computed(() => {
    const { games, read } = this.course();
    return sayGame(games[Math.min(read.length, games.length - 1)]);
  });

  protected readonly rows = computed(() => {
    const { games, read, result } = this.course();
    const live = this.teacher.live().lines();
    return this.games().map((game) => {
      const index = games.indexOf(game);
      const done = read.find((one) => one.game === game);
      const points: Point[] = done ? done.line.map((chance, ply) => [ply, chance]) : live[index];
      const tip = points.at(-1);
      return {
        id: game.id,
        name: sayGame(game),
        spoken: done ? saySeen(done.chances) : '',
        path: smoothLine(points.map(([ply, chance]) => [ply, 100 - chance])),
        /** Chess sites know the scores of some games. Then nobody has seen the line grow. */
        isSudden: !!done && live[index].length < game.moves.length / 2,
        tip: !done && tip ? this.place(tip) : undefined,
        dots: (done?.chances ?? []).map(({ ply, wasSeen, pattern }) => ({
          ...this.place([ply - 1, done!.line[ply - 1] ?? 50]),
          wasSeen,
          isAside: result !== undefined && pattern !== result.goal,
        })),
      };
    });
  });

  private place = ([ply, chance]: Point) => ({ x: (ply / this.width()) * 100, y: 100 - chance });
}
