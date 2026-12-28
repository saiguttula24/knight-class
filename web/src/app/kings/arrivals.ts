import { topicOf, viewOf } from '../../../../api/src/chess/lesson/topic';
import type { PlayedGame } from '../games/game';
import type { TurningPoint } from '../rescue/turning-point';
import type { KeptKing, Memory } from './memory';
import { pack } from './pack';

// Which games come to the shelf, and which ones have to leave.

const MOST_KINGS = 60;
/** Whoever has won back nearly all of them still gets new ones. */
const ALWAYS_ROOM_FOR = 10;
/** With fewer kings than this, drawn and won games help out. */
const ENOUGH_KINGS = 3;

export const isLost = ({ result }: PlayedGame): boolean => result === 'lost';
export const newestFirst = (kings: KeptKing[]): KeptKing[] =>
  [...kings].sort((a, b) => b.date - a.date);

/** A pasted game has an id of its own, and the site can send the same game later. */
export const isSameGame = (one: PlayedGame, two: PlayedGame): boolean =>
  one.id === two.id ||
  ([one.from, two.from].includes('pasted') &&
    one.side === two.side &&
    one.moves.join() === two.moves.join());

/** Lost games go to the shelf. The others wait behind it, as long as they may be needed. */
export function takeIn(memory: Memory, games: PlayedGame[]): Memory {
  const { kings, spares } = memory;
  const known = [...kings.map(({ game }) => game), ...spares];
  const fresh = games.filter((game) => !known.some((one) => isSameGame(one, game)));
  const lost = fresh.filter(isLost).map((game) => fallenKing(game));
  const others = hasEnough(kings) ? [] : fresh.filter((game) => !isLost(game));
  return {
    ...memory,
    kings: makeRoom([...kings, ...lost]),
    spares: [...others, ...spares],
  };
}

export const fallenKing = (game: PlayedGame, date = game.playedAt ?? 0): KeptKing => ({
  game,
  look: 'waiting',
  remembered: 0,
  date,
});

export const addKing = (memory: Memory, king: KeptKing): Memory => ({
  ...memory,
  kings: makeRoom([...memory.kings, king]),
});

/** What the engine should look at next: the newest king that waits, or else a game behind the shelf */
export function pickGame(
  { kings, spares }: Memory,
  unreadable: ReadonlySet<string> = new Set(),
): PlayedGame | undefined {
  const waiting = newestFirst(kings.filter(({ look }) => look === 'waiting'));
  return [...waiting.map(({ game }) => game), ...spares].find(({ id }) => !unreadable.has(id));
}

/** The engine has looked at the game. It becomes a king that can be played, or it leaves. */
export function settle(memory: Memory, game: PlayedGame, point?: TurningPoint): Memory {
  const isThis = ({ id }: PlayedGame) => id === game.id;
  const spare = memory.spares.find(isThis);
  const king = memory.kings.find((one) => isThis(one.game)) ?? (spare && fallenKing(spare));
  // Another tab can have been faster, and its king may stand already.
  if (king?.look !== 'waiting') return memory;

  const others = memory.kings.filter((one) => one !== king);
  const kings = makeRoom([...others, ...prepared(king, point)]);
  const spares = hasEnough(kings) ? [] : memory.spares.filter((one) => one !== spare);
  return { ...memory, kings, spares };
}

function prepared(king: KeptKing, point?: TurningPoint): KeptKing[] {
  // The scores of the site were only there to help the engine.
  const { scores, ...game } = king.game;
  if (point) {
    const topic = point.facts && topicOf(viewOf(point.facts));
    return [{ ...king, game, look: 'ready', point: pack(point), topic }];
  }
  // Somebody has won it back before the engine had looked. It stays, and without a key move it never wobbles.
  return king.wonBackAt ? [{ ...king, game, look: 'ready', wobblesAt: undefined }] : [];
}

const hasEnough = (kings: KeptKing[]): boolean =>
  kings.filter(({ isGuest, look }) => !isGuest && look === 'ready').length >= ENOUGH_KINGS;

/** If there are too many, the oldest ones that nobody has won back leave. A king that stands stays forever. */
export function makeRoom(kings: KeptKing[]): KeptKing[] {
  const fallen = newestFirst(kings.filter(({ wonBackAt }) => !wonBackAt));
  const room = Math.max(ALWAYS_ROOM_FOR, MOST_KINGS - (kings.length - fallen.length));
  const leaving = new Set(fallen.slice(room));
  return kings.filter((king) => !leaving.has(king));
}
