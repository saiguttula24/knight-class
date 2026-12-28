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
  untracked,
  viewChild,
} from '@angular/core';
import { Chess, type Square } from 'chess.js';
import { followPointer } from '../../board/follow-pointer';
import { rowsOf, type Spot, spotOf, squareAt } from '../../board/geometry';
import { follow, type PlacedPiece } from '../../board/placement';
import { Promotion } from '../../board/promotion';
import { describeChange, describePosition, list, turnOf } from '../../board/words';
import { NAMES, type PieceLetter } from '../../pieces/shapes';
import type { View } from '../contract';
import { HEARTS, isOnBody, SHADOW_ON_NEIGHBOR } from './bodies';
import { cameraAt, layOnBoard, project, STONE_UNIT, unproject } from './camera';
import { drawPlan, middleOf, RING, spoke } from './drawing';
import { flatPicture, GROUNDS, Pictures, shadowPicture, solidPicture } from './pictures';

interface TablePiece extends PlacedPiece {
  /** On its way to the viewer it passes in front of the others, on its way back behind them. */
  comesNearer: boolean;
}
interface PromotionMove {
  from: string;
  to: string;
  byKeyboard: boolean;
}
/** A piece in the hand: where it is, and the square on which it would land */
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
/** Milliseconds for the way from one view to the other */
const FLIGHT = 500;

/** So wide is one square in the styles of a piece, in percent of the picture */
const PIECE_UNIT = 10;
/** So close to the middle of a square, in squares, a click means the square and not the head that covers it. */
const GOAL = 0.25;
/** Pixels. A hand that trembles does not drag. */
const STILL = 4;
/** So much of the light is missing where a piece takes the sun away. */
const SHADE = 0.3;

const isCalm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const withinBoard = (place: number) => Math.min(Math.max(place, 0), 8);
const easeInOut = (share: number) => (share < 0.5 ? 4 * share ** 3 : 1 - (2 - 2 * share) ** 3 / 2);

let tables = 0;

/**
 * A board of stone with pieces of porcelain, in 3D and from above. It always shows the position in `fen`. When
 * somebody makes a move, it says so with `moved`, and if the position stays the same, the piece goes back.
 */
@Component({
  selector: 'app-table',
  imports: [Promotion],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './table.html',
  styleUrls: ['./table.css', './pieces.css', './lines.css'],
  host: { '(document:keydown.escape)': 'putBack()' },
})
export class Table {
  readonly fen = input.required<string>();
  readonly view = input<View>('3d');
  /** The pupil has White and may move now. */
  readonly movable = input(false);
  /** 'e2e4' */
  readonly lastMove = input<string>();
  /** Leads the hand: the square 'e2', or the move 'e2e4'. Then its target glows as soon as the piece is picked up. */
  readonly guide = input<string>();
  /** What belongs together, for example a fork: a circle around every named square, and lines between them */
  readonly links = input<[string, string][]>([]);
  /** A plan: a dotted line with a head */
  readonly arrows = input<{ from: string; to: string }[]>([]);
  readonly label = input('Chess board');
  readonly moved = output<string>();

  protected readonly descriptionId = `table-${++tables}`;

  private readonly frame = viewChild.required<ElementRef<HTMLElement>>('frame');

  private readonly chess = computed(() => new Chess(this.fen()));
  private readonly pieces = linkedSignal<string, TablePiece[]>({
    source: this.fen,
    computation: (fen, previous) => {
      const before = new Map(previous?.value.map(({ id, square }) => [id, square]));
      return follow(previous?.value ?? [], fen).map((piece) => ({
        ...piece,
        comesNearer: piece.square[1] < (before.get(piece.id) ?? piece.square)[1],
      }));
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

  private readonly targets = computed(() => {
    const square = this.held() as Square | null;
    const moves = square ? this.chess().moves({ verbose: true, square }) : [];
    return new Map<string, (typeof moves)[number]>(moves.map((move) => [move.to, move]));
  });

  /** A click, a tap or the Enter key on a square */
  private press(square: string): void {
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
    return (
      this.movable() &&
      turnOf(this.fen()) === 'white' &&
      this.pieceOn().get(square)?.color === 'white'
    );
  }

  private pickUp(square: string): void {
    this.held.set(square);
    const goals = [...this.targets().keys()];
    this.announcement.set(
      `${this.describe(square)}, picked up. ${goals.length ? `Can go to ${list(goals)}.` : 'It has no possible move.'}`,
    );
  }

  private play(square: string): void {
    const { from, to, promotion } = this.targets().get(square)!;
    this.held.set(null);
    if (!promotion) return this.moved.emit(from + to);
    const byKeyboard = this.frame().nativeElement.contains(document.activeElement);
    this.promotion.set({ from, to, byKeyboard });
    this.announcement.set('Choose the new piece.');
  }

  // ------------------------------------------------------------- mouse and touch

  /** True from the press on a piece to the click that ends it. That click is no second press. */
  private isGrabbed = false;

  protected click(event: MouseEvent): void {
    const isEndOfGrab = this.isGrabbed && event.detail > 0;
    this.isGrabbed = false;
    if (isEndOfGrab) return;
    const square = this.squareUnder(event);
    if (square) this.press(square);
    else this.held.set(null);
  }

  protected grab(start: PointerEvent): void {
    const square = this.squareUnder(start);
    this.isGrabbed = !!square && start.button === 0 && start.isPrimary && this.canPickUp(square);
    if (!square || !this.isGrabbed) return;
    const wasHeld = this.held() === square;
    if (!wasHeld) this.pickUp(square);

    const foot = project(this.camera(), middleOf(square));
    const grip = this.placeOf(start);
    /** The foot of the piece on the board, while the hand holds it where it took it */
    const footBelow = (event: MouseEvent): Spot => {
      const { x, y } = this.placeOf(event);
      return unproject(this.camera(), { x: foot.x + x - grip.x, y: foot.y + y - grip.y });
    };
    // From above the hand points at the square. In 3D it may hold the head, and the foot shows the square.
    const landing = (event: MouseEvent) =>
      this.isSolid() ? squareAt(footBelow(event), 'white') : this.stoneUnder(event);
    const isStill = (event: MouseEvent) =>
      Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) < STILL;

    followPointer(start, {
      move: (event) => {
        if (this.held() !== square || (!this.drag() && isStill(event))) return;
        const { x, y } = footBelow(event);
        this.drag.set({
          x: withinBoard(x),
          y: withinBoard(y),
          isTouch: start.pointerType === 'touch',
          over: landing(event),
        });
      },
      drop: (event) => {
        if (this.held() !== square) return;
        const isClick = !this.drag();
        // A second click may mean the square that the piece in the hand hides.
        const target = isClick ? this.stoneUnder(event) : landing(event);
        this.drag.set(null);
        if (!wasHeld && (isClick || target === square)) return;
        if (!target || !this.targets().has(target)) return this.held.set(null);
        this.play(target);
      },
      cancel: () => this.held.set(null),
    });
  }

  /** In percent of the picture */
  private placeOf({ clientX, clientY }: MouseEvent): Spot {
    const { left, top, width } = this.frame().nativeElement.getBoundingClientRect();
    return { x: ((clientX - left) / width) * 100, y: ((clientY - top) / width) * 100 };
  }

  private stoneUnder(event: MouseEvent): string | undefined {
    return squareAt(unproject(this.camera(), this.placeOf(event)), 'white');
  }

  /**
   * A piece in 3D also covers the square behind it, and a click on its body means the piece. While another piece is in the
   * hand, the middle of a square where it can go counts more, even behind a head.
   */
  private squareUnder(event: MouseEvent): string | undefined {
    const isFromKeyboard = event.type === 'click' && event.detail === 0;
    if (isFromKeyboard) return (event.target as HTMLElement).dataset['square'];
    const stone = this.stoneUnder(event);
    if (!this.isSolid() || (stone && this.isGoal(stone, event))) return stone;
    const [camera, place] = [this.camera(), this.placeOf(event)];
    const [front] = this.pieces()
      .filter(({ letter, square }) => isOnBody(camera, letter, middleOf(square), place))
      .sort((a, b) => a.square[1].localeCompare(b.square[1]));
    return front?.square ?? stone;
  }

  private isGoal(square: string, event: MouseEvent): boolean {
    if (!this.targets().has(square)) return false;
    const [spot, middle] = [unproject(this.camera(), this.placeOf(event)), middleOf(square)];
    return Math.hypot(spot.x - middle.x, spot.y - middle.y) < GOAL;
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
    const { x, y } = spotOf(this.focused(), 'white');
    const next = squareAt({ x: x + step[0], y: y + step[1] }, 'white');
    if (next) this.focus(next);
  }

  private focus(square: string): void {
    this.frame().nativeElement.querySelector<HTMLElement>(`[data-square=${square}]`)!.focus();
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

  // ------------------------------------------------------------- pictures

  private readonly pictures = new Pictures();

  /** Everything that a view needs for this position */
  private picturesOf(view: View): string[] {
    const pieces = this.pieces();
    if (view === '2d') return [GROUNDS['2d'], ...pieces.map(flatPicture)];
    return [
      GROUNDS['3d'],
      ...pieces.map((piece) => solidPicture(piece, piece.square)),
      ...pieces.map(shadowPicture),
    ];
  }

  private readonly nextPictures = computed(() =>
    this.chess()
      .moves({ verbose: true })
      .map(({ color, piece, promotion, to }) =>
        solidPicture({ color: color === 'w' ? 'white' : 'black', letter: promotion ?? piece }, to),
      ),
  );

  private isLoaded(view: View): boolean {
    return this.picturesOf(view).every((picture) => this.pictures.isSettled(picture));
  }

  private readonly isComplete = computed(() => this.isLoaded(this.view()));

  private readonly solids = linkedSignal<TablePiece[], Map<number, string | undefined>>({
    source: this.pieces,
    computation: (pieces, previous) =>
      new Map(
        pieces.map((piece) => {
          const shown = previous?.value.get(piece.id);
          return [piece.id, this.pictures.solid(piece, piece.square, shown)];
        }),
      ),
  });

  // ------------------------------------------------------------- the two views

  /** The wanted view, as soon as its pictures are there */
  private readonly shownView = linkedSignal<View, View | undefined>({
    source: this.view,
    computation: (view, previous) => (this.isLoaded(view) ? view : previous?.value),
  });
  protected readonly isReady = computed(() => !!this.shownView());
  /** 0 in 3D, 1 from above, and in between the camera is on its way. */
  private readonly flatness = signal(0);
  protected readonly isSolid = computed(() => this.flatness() === 0);
  protected readonly isFlat = computed(() => this.flatness() === 1);
  private readonly camera = computed(() => cameraAt(this.flatness()));

  private flyTo(goal: number): () => void {
    const start = this.flatness();
    const began = performance.now();
    let frame = 0;
    const next = () => {
      const share = Math.min(1, (performance.now() - began) / FLIGHT);
      this.flatness.set(share === 1 ? goal : start + (goal - start) * easeInOut(share));
      if (share < 1) frame = requestAnimationFrame(next);
    };
    next();
    return () => cancelAnimationFrame(frame);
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

    effect(() => this.pictures.load(this.picturesOf(this.view()), 'high'));
    effect(() => {
      if (!this.isComplete()) return;
      this.pictures.load(this.picturesOf(this.view() === '3d' ? '2d' : '3d'), 'low');
      if (this.view() === '3d') this.pictures.load(this.nextPictures(), 'low');
    });

    let isFirst = true;
    effect((onCleanup) => {
      const view = this.shownView();
      if (!view) return;
      const goal = view === '2d' ? 1 : 0;
      if (isFirst || isCalm()) this.flatness.set(goal);
      else onCleanup(untracked(() => this.flyTo(goal)));
      isFirst = false;
    });
  }

  // ------------------------------------------------------------- drawing

  protected readonly grounds = GROUNDS;
  protected readonly layout = computed(() => layOnBoard(this.camera()));
  /** What is seen of both views. The stone changes where they still lie on each other, the pieces on their way. */
  protected readonly blend = computed(() => {
    const until = (from: number, to: number) =>
      Math.min(1, Math.max(0, (this.flatness() - from) / (to - from)));
    return {
      ground: 1 - until(0.1, 0.35),
      slab: until(0, 0.1),
      below: until(0.4, 1),
      // All shadows together are one layer, so the stone does not get darker where two of them meet.
      shadows: SHADE * (1 - until(0.1, 0.5)),
      solid: 1 - until(0.4, 0.75),
      icon: until(0.25, 0.6),
      // From above a standing piece looks shorter and shorter, and the flat one gets up.
      solidHeight: `1 ${1 - 0.6 * this.flatness()}`,
      iconHeight: `1 ${0.4 + 0.6 * this.flatness()}`,
    };
  });

  private readonly glowing = computed(() => {
    const [from, to] = [this.guide()?.slice(0, 2), this.guide()?.slice(2, 4)];
    return this.held() === from ? to : from;
  });

  protected readonly rows = computed(() => {
    const lastMove = this.lastMove();
    return rowsOf('white').map((row) =>
      row.map((square) => {
        const target = this.targets().get(square);
        return {
          name: square,
          label: target ? `${this.describe(square)}, possible move` : this.describe(square),
          isLast: !!lastMove && [lastMove.slice(0, 2), lastMove.slice(2, 4)].includes(square),
          isGlowing: square === this.glowing(),
          target: target && (target.captured ? 'capture' : 'step'),
        };
      }),
    );
  });

  protected readonly drawnPieces = computed(() => {
    const [camera, promotion, drag] = [this.camera(), this.promotion(), this.drag()];
    return this.pieces().map((piece) => {
      const square = piece.square === promotion?.from ? promotion.to : piece.square;
      const inHand = piece.square === this.held() ? drag : null;
      const foot = inHand ?? middleOf(square);
      const { x, y, unit } = project(camera, foot);
      const [icon, shadow] = [flatPicture(piece), shadowPicture(piece)];
      return {
        id: piece.id,
        kind: piece.letter,
        place: `${x}cqi ${y}cqi`,
        size: unit / PIECE_UNIT,
        row: Math.floor(foot.y),
        shadowPlace: `${foot.x * STONE_UNIT}cqi ${foot.y * STONE_UNIT}cqi`,
        comesNearer: piece.comesNearer,
        solid: this.solids().get(piece.id),
        isWhite: piece.color === 'white',
        shade: inHand ? 0 : this.shadeOn(square),
        icon: this.pictures.has(icon) ? icon : undefined,
        shadow: this.pictures.has(shadow) ? shadow : undefined,
        isOwn: this.canPickUp(piece.square),
        isHeld: piece.square === this.held(),
        isDragged: !!inHand,
        isTouched: !!inHand?.isTouch,
        isTarget: piece.square === drag?.over && this.targets().has(piece.square),
      };
    });
  });

  /** How high the piece on the left takes the sun away */
  private shadeOn(square: string): number {
    const { x, y } = spotOf(square, 'white');
    const neighbor = this.pieceOn().get(squareAt({ x: x - 1, y }, 'white') ?? '');
    return neighbor ? SHADOW_ON_NEIGHBOR[neighbor.letter] : 0;
  }

  protected readonly drawnLinks = computed(() => {
    const camera = this.camera();
    const heart = (square: string) => {
      const piece = this.pieceOn().get(square);
      return project(camera, middleOf(square), piece ? HEARTS[piece.letter] : 0);
    };
    return {
      rings: [...new Set(this.links().flat())].map(heart),
      spokes: this.links().map(([from, to]) => spoke(heart(from), heart(to))),
    };
  });
  protected readonly drawnPlans = computed(() =>
    this.arrows().map(({ from, to }) => drawPlan(this.camera(), from, to)),
  );
  protected readonly ring = RING;

  protected readonly drawnPromotion = computed(() => {
    const promotion = this.promotion();
    return promotion && { ...promotion, ...project(this.camera(), middleOf(promotion.to)) };
  });
}
