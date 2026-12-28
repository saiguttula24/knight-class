import { signal } from '@angular/core';

export interface Picture<T> {
  view: T;
  /** Milliseconds */
  time: number;
}

/** Pictures that follow each other. Whoever touches the board cuts the film short. */
export class Film<T> {
  private readonly picture = signal<T | undefined>(undefined);
  /** Undefined when no film is running */
  readonly now = this.picture.asReadonly();
  private timer?: ReturnType<typeof setTimeout>;
  private end?: () => void;

  /** Resolves when the film is over, also if somebody has cut it. */
  show(pictures: Picture<T>[]): Promise<void> {
    this.cut();
    return new Promise((resolve) => {
      this.end = resolve;
      const next = (index: number) => {
        if (index === pictures.length) return this.cut();
        this.picture.set(pictures[index].view);
        this.timer = setTimeout(() => next(index + 1), pictures[index].time);
      };
      next(0);
    });
  }

  cut(): void {
    clearTimeout(this.timer);
    this.picture.set(undefined);
    this.end?.();
    this.end = undefined;
  }
}
