import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Chess, type Square } from 'chess.js';
import type { Color, Mark } from '../../../../api/src/contract';
import { Piece } from '../pieces/piece';
import { NAMES, type PieceLetter } from '../pieces/shapes';
import { drawArrow, type ArrowKind } from './arrows';
import { followPointer } from './follow-pointer';
import { isLight, rowsOf, spotOf, squareAt, type Spot } from './geometry';
import { follow, type PlacedPiece } from './placement';
import { Promotion } from './promotion';
import { describeChange, describePosition, list, turnOf } from './words';

export interface Arrow {
  from: string;
  to: string;
  kind: ArrowKind;
}
export interface SquareMark {
  square: string;
  /** '+' stands on a king in check, '!' on a good move */
  sign: Mark | '!' | '+';
}

interface PromotionMove {
  from: string;
  to: string;
  byKeyboard: boolean;
}

/** A piece in the hand: where it is, and the square below the pointer */
interface Drag extends Spot {
  isTouch: boolean;
  over?: string;
}

const STEPS: Record<string, [x: number, y: number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
/** Milliseconds. While a game plays quickly over the board, a screen reader hears only where it stops. */
const QUIET = 400;

/** The center of a dragged piece stays on the board. */
const withinBoard = (place: number) => Math.min(Math.max(place, -0.5), 7.5);

let boards = 0;

/**
 * A chess board that always shows the position in `fen`. When somebody makes a move, it says so with `moved`
 * and expects the new position at once. If the position stays the same, the piece goes back to its square.
 */
@Component({
  selector: 'app-board',
  imports: [Piece, Promotion],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './board.html',
  styleUrl: './board.css',
  host: { '(document:keydown.escape)': 'putBack()' },
})
export class Board {
  readonly fen = input.required<string>();
  readonly orientation = input<Color>('white');
  readonly lastMove = input<string>();
  readonly arrows = input<Arrow[]>([]);
  readonly marks = input<SquareMark[]>([]);
  /** Leads the hand: the square 'e2', or the move 'e2e4'. Then its target glows as soon as the piece is picked up. */
  readonly guide = input<string>();
  readonly movable = input<Color | null>(null);
  readonly label = input('Chess board');
  readonly moved = output<string>();

  protected readonly descriptionId = `board-${++boards}`;

  private readonly squares = viewChild.required<ElementRef<HTMLElement>>('squares');

  private readonly chess = computed(() => new Chess(this.fen()));
  private readonly pieces = linkedSignal<{ fen: string; orientation: Color }, PlacedPiece[]>({
    source: () => ({ fen: this.fen(), orientation: this.orientation() }),
    computation: ({ fen, orientation }, previous) => {
      const pieces = follow(previous?.value ?? [], fen);
      const isTurned = previous?.source.orientation !== orientation;
      return isTurned ? pieces.map((piece) => ({ ...piece, slide: 0 })) : pieces;
    },
  });
  private readonly pieceOn = computed(
    () => new Map(this.pieces().map((piece) => [piece.square, piece])),
  );

  // ------------------------------------------------------------- making a move

  /** A new position or a new turn ends whatever somebody was doing. */
  private readonly turn = computed(() => `${this.fen()} ${this.movable()}`);
  /** The square of the piece that was picked up */
  protected readonly held = linkedSignal<string, string | null>({
    source: this.turn,
    computation: () => null,
  });
  protected readonly drag = linkedSignal<string | null, Drag | null>({
    source: this.held,
    computation: () => null,
  });
  /** A pawn move that waits for the choice of the new piece */
  private readonly promotion = linkedSignal<string, PromotionMove | null>({
    source: this.turn,
    computation: () => null,
  });
  /** The piece that was just let go: it has only a short way to the center of its square. */
  protected readonly dropped = signal<number | null>(null);

  private readonly targets = computed(() => {
    const square = this.held() as Square | null;
    const moves = square ? this.chess().moves({ verbose: true, square }) : [];
    return new Map<string, (typeof moves)[number]>(moves.map((move) => [move.to, move]));
  });

  /** A click, a tap or the Enter key on a square */
  protected press(square: string): void {
    const held = this.held();
    if (held && this.targets().has(square)) return this.play(square);
    if (square !== held && this.canPickUp(square)) return this.pickUp(square);
    if (held) this.announcement.set(square === held ? 'Put back.' : `Not possible: ${square}.`);
    this.held.set(null);
  }

  protected choose(letter: PieceLetter): void {
    const { from, to } = this.promotion()!;
    this.endPromotion(to);
    this.moved.emit(from + to + letter);
  }

  protected putBack(): void {
    this.held.set(null);
    const promotion = this.promotion();
    if (promotion) this.endPromotion(promotion.from);
  }

  private endPromotion(square: string): void {
    if (this.promotion()?.byKeyboard) this.focus(square);
    this.promotion.set(null);
  }

  private canPickUp(square: string): boolean {
    const movable = this.movable();
    return this.pieceOn().get(square)?.color === movable && turnOf(this.fen()) === movable;
  }

  private pickUp(square: string): void {
    this.held.set(square);
    this.dropped.set(null);
    const goals = [...this.targets().keys()];
    this.announcement.set(
      `${this.describe(square)}, picked up. ${goals.length ? `Can go to ${list(goals)}.` : 'It has no possible move.'}`,
    );
  }

  private play(square: string): void {
    const { from, to, promotion } = this.targets().get(square)!;
    this.held.set(null);
    if (!promotion) return this.moved.emit(from + to);
    const byKeyboard = this.squares().nativeElement.contains(document.activeElement);
    this.promotion.set({ from, to, byKeyboard });
    this.announcement.set('Choose the new piece.');
  }

  // ------------------------------------------------------------- mouse and touch

  /** True from the press on a piece to the click that ends it. That click is no second press. */
  private isGrabbed = false;

  protected click(event: MouseEvent, square: string): void {
    const isEndOfGrab = this.isGrabbed && event.detail > 0;
    this.isGrabbed = false;
    if (!isEndOfGrab) this.press(square);
  }

  protected grab(start: PointerEvent, square: string): void {
    this.isGrabbed = start.button === 0 && start.isPrimary && this.canPickUp(square);
    if (!this.isGrabbed) return;
    const wasHeld = this.held() === square;
    if (!wasHeld) this.pickUp(square);

    const place = ({ clientX, clientY }: PointerEvent): Spot => {
      const { left, top, width } = this.squares().nativeElement.getBoundingClientRect();
      return { x: ((clientX - left) / width) * 8, y: ((clientY - top) / width) * 8 };
    };
    const origin = spotOf(square, this.orientation());
    const grip = place(start);

    followPointer(start, {
      move: (event) => {
        if (this.held() !== square) return;
        const { x, y } = place(event);
        this.drag.set({
          x: withinBoard(origin.x + x - grip.x),
          y: withinBoard(origin.y + y - grip.y),
          isTouch: start.pointerType === 'touch',
          over: squareAt({ x, y }, this.orientation()),
        });
      },
      drop: (event) => {
        if (this.held() !== square) return;
        const target = squareAt(place(event), this.orientation());
        this.drag.set(null);
        if (target === square && !wasHeld) return;
        if (!target || !this.targets().has(target)) return this.held.set(null);
        this.dropped.set(this.pieceOn().get(square)!.id);
        this.play(target);
      },
      cancel: () => this.held.set(null),
    });
  }

  // ------------------------------------------------------------- keyboard

  /** The one square that the Tab key reaches. From there the arrow keys walk. If the board leads somewhere, it is there already. */
  protected readonly focused = linkedSignal<string | undefined, string>({
    source: this.guide,
    computation: (guide, previous) => guide?.slice(0, 2) ?? previous?.value ?? 'e4',
  });

  protected walk(event: KeyboardEvent): void {
    const step = STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    const { x, y } = spotOf(this.focused(), this.orientation());
    const next = squareAt({ x: x + step[0], y: y + step[1] }, this.orientation());
    if (next) this.focus(next);
  }

  private focus(square: string): void {
    this.squares().nativeElement.querySelector<HTMLElement>(`[data-square=${square}]`)!.focus();
  }

  // ------------------------------------------------------------- words

  protected readonly announcement = signal('');
  protected readonly description = computed(() =>
    describePosition(this.pieces(), turnOf(this.fen())),
  );

  private describe(square: string): string {
    const piece = this.pieceOn().get(square);
    return piece ? `${square}, ${piece.color} ${NAMES[piece.letter]}` : square;
  }

  constructor() {
    let heard: string | undefined;
    effect((onCleanup) => {
      const fen = this.fen();
      heard ??= fen;
      const timer = setTimeout(() => {
        if (heard !== fen) this.announcement.set(describeChange(heard!, fen));
        heard = fen;
      }, QUIET);
      onCleanup(() => clearTimeout(timer));
    });
  }

  // ------------------------------------------------------------- drawing

  private readonly glowing = computed(() => {
    const [from, to] = [this.guide()?.slice(0, 2), this.guide()?.slice(2, 4)];
    return this.held() === from ? to : from;
  });

  protected readonly rows = computed(() => {
    const lastMove = this.lastMove();
    return rowsOf(this.orientation()).map((row, y) =>
      row.map((square, x) => {
        const target = this.targets().get(square);
        return {
          name: square,
          label: target ? `${this.describe(square)}, possible move` : this.describe(square),
          rank: x === 0 ? square[1] : '',
          file: y === 7 ? square[0] : '',
          isLight: isLight(square),
          isLast: !!lastMove && [lastMove.slice(0, 2), lastMove.slice(2, 4)].includes(square),
          isGlowing: square === this.glowing(),
          isOwn: this.canPickUp(square),
          target: target && (target.captured ? 'capture' : 'step'),
        };
      }),
    );
  });
  protected readonly drawnPieces = computed(() => {
    const [promotion, drag] = [this.promotion(), this.drag()];
    return this.pieces().map((piece) => {
      const square = piece.square === promotion?.from ? promotion.to : piece.square;
      const inHand = piece.square === this.held() ? drag : null;
      return {
        ...piece,
        ...(inHand ?? spotOf(square, this.orientation())),
        isLifted: !!inHand,
        isTouched: !!inHand?.isTouch,
        isTarget: piece.square === drag?.over && this.targets().has(piece.square),
      };
    });
  });
  protected readonly drawnArrows = computed(() =>
    this.arrows().map(({ from, to, kind }) => ({
      kind,
      ...drawArrow(spotOf(from, this.orientation()), spotOf(to, this.orientation()), kind),
    })),
  );
  protected readonly drawnMarks = computed(() =>
    this.marks().map(({ square, sign }) => ({ sign, ...spotOf(square, this.orientation()) })),
  );
  protected readonly drawnPromotion = computed(() => {
    const promotion = this.promotion();
    return promotion && { ...promotion, ...spotOf(promotion.to, this.orientation()) };
  });
}
