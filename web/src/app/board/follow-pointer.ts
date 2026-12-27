export interface PointerFollower {
  move: (event: PointerEvent) => void;
  drop: (event: PointerEvent) => void;
  cancel: () => void;
}

/** Follows one finger or the mouse from the press to the moment it lets go, also outside of the element. */
export function followPointer(start: PointerEvent, follower: PointerFollower): void {
  const element = start.currentTarget as HTMLElement;
  const end = new AbortController();
  const on = (
    type: 'pointermove' | 'pointerup' | 'pointercancel',
    handle: (event: PointerEvent) => void,
  ) =>
    element.addEventListener(
      type,
      (event) => {
        if (event.pointerId === start.pointerId) handle(event);
      },
      { signal: end.signal },
    );

  element.setPointerCapture(start.pointerId);
  on('pointermove', follower.move);
  on('pointerup', (event) => {
    end.abort();
    follower.drop(event);
  });
  on('pointercancel', () => {
    end.abort();
    follower.cancel();
  });
}
