import { computed, type Signal } from '@angular/core';
import type { Line } from '../../../../api/src/contract';
import type { BoardView } from '../board/board-view';
import { isCalm } from '../king/movements';
import { Rescue, type RescueState } from '../rescue/rescue';
import type { RescueEngine } from '../rescue/rescue-engine';
import { WINNING } from '../rescue/turning-point';
import { Film } from './film';
import { OneMove } from './one-move';
import {
  drawRescue,
  filmAnswer,
  filmLastMove,
  filmRewind,
  isUntouched,
  type Start,
} from './pictures';
import { startOf, type Task } from './task';
import { sayState } from './words';

/** With this chance to win, the other one gives up. */
const GIVES_UP = 95;

/** One try to win a king back: the rescue, and the short films around it. */
export class Attempt {
  private readonly rescue: Pick<Rescue, 'state' | 'play' | 'askForHelp' | 'close'>;
  private readonly film = new Film<BoardView>();
  private readonly start: Start;

  readonly state: Signal<RescueState>;
  readonly isWon = computed(() => this.state().phase === 'won-back');
  /** The key move of a wobbling king is on the board. One good move is all it wants to see. */
  readonly isFound = computed(
    () => this.task.kind === 'recall' && (this.isWon() || this.state().praise !== undefined),
  );
  private hasStumbled = false;
  /** Where the visitor plays on */
  readonly fen: string;
  readonly board = computed<BoardView>(
    () => this.film.now() ?? drawRescue(this.state(), this.start),
  );
  /** What happened in the game, until the visitor begins */
  readonly story = computed(() => (isUntouched(this.state()) ? this.task.ours?.about : undefined));
  readonly says = computed(() =>
    this.isFound()
      ? 'That is the move.'
      : sayState(this.state(), this.task, this.start.played?.san),
  );

  /** Moves in these words can be pressed: the move of the game, and the answer to a bad one, to see it once more. */
  readonly lines = computed<Line[]>(() => {
    const line = this.state().stop?.answer ?? this.task.point.facts?.played;
    return line ? [line] : [];
  });

  /** How close the other one is to giving up, 0 to 1. Only the last step of a won position depends on that. */
  readonly closeness = computed(() => {
    const { good, goal, chance } = this.state();
    const isLastStep = good === goal - 1 && this.task.point.chanceBefore >= WINNING;
    return isLastStep ? Math.min(1, Math.max(0, (chance - WINNING) / (GIVES_UP - WINNING))) : 0;
  });

  constructor(
    readonly task: Task,
    engine: RescueEngine,
  ) {
    const { game, point, goal, kind } = task;
    const { side, opponentRating } = game;
    const { fen, moves, played } = startOf(task);
    this.fen = fen;
    // Whoever has to remember a move gets no arrow, and on the very first board one glowing square says it all.
    const isShown = kind !== 'recall' && kind !== 'first';
    this.start = {
      side,
      played: isShown ? played : undefined,
      mark: point.facts?.mark,
      only: kind === 'first' ? point.best.line[0] : undefined,
    };
    this.rescue = this.start.only
      ? new OneMove(fen, this.start.only, point.facts?.played)
      : new Rescue(
          { fen, side, best: point.best, gameMove: played?.uci, opponentRating, goal, moves },
          engine,
        );
    this.state = this.rescue.state;
  }

  /** A lost game goes back from its end to the move where it can be won. On every other board the last move is made. */
  arrive(): void {
    const { kind, game, point } = this.task;
    if (!isCalm())
      void this.film.show(
        kind === 'own' ? filmRewind(game, point.ply) : filmLastMove(game, point.ply),
      );
  }

  /** The board is in the hand of the visitor again, at once. */
  cut = (): void => this.film.cut();

  async play(uci: string): Promise<void> {
    this.cut();
    await this.rescue.play(uci);
    const { phase, stop } = this.state();
    if (phase !== 'stopped' || !stop) return;
    this.hasStumbled = true;
    await this.film.show(filmAnswer(stop));
    // On the very first board nobody has to look for the better move.
    if (this.start.only && !this.isWon()) this.rescue.askForHelp();
  }

  help(): void {
    this.cut();
    this.hasStumbled = true;
    this.rescue.askForHelp();
  }

  /** Without help and without a wrong move */
  isClean = (): boolean => !this.hasStumbled;

  close(): void {
    this.cut();
    this.rescue.close();
  }
}
