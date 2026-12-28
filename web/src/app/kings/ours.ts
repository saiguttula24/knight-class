import type { PlayedGame } from '../games/game';
import type { TurningPoint } from '../rescue/turning-point';
import first from './first-king.json';
import { unpack, type PackedPoint } from './pack';

/** A king from a famous game, or from one that we made up */
export interface OurKing {
  id: string;
  game: PlayedGame;
  point: TurningPoint;
  /** Who played and when, at most 34 characters: 'Anderssen against Dufresne, 1852'. Only for famous games. */
  who?: string;
  /** What makes curious, at most 105 characters: 'The world champion overlooks a checkmate in one move.' */
  about?: string;
  /** So many good moves win it back. The first king needs only one. */
  goal?: number;
}

/** What the script in api/scripts/kings writes into the files */
export type PackedKing = Omit<OurKing, 'point'> & { point: PackedPoint };

const DAY = 86_400_000;
/** The first king of the file belongs to this day. New ones go to its end, so that a shared day keeps its king. */
const FIRST_DAY = Date.UTC(2026, 11, 27);

const read = ({ point, ...king }: PackedKing): OurKing => ({ ...king, point: unpack(point) });

/** The king on the first page. One move wins it back. */
export const firstKing = (): OurKing => read(first as PackedKing);

/** The same king for everybody. `day` is a day like '2026-12-27'. */
export async function kingOfTheDay(day: string): Promise<OurKing> {
  const days = (Date.parse(day) - FIRST_DAY) / DAY;
  if (!Number.isInteger(days)) throw new Error('There is no such day. Try the king of today.');
  const kings = await load('daily');
  return kings.at(days % kings.length)!;
}

export const famousKings = (): Promise<OurKing[]> => load('famous');

async function load(file: 'daily' | 'famous'): Promise<OurKing[]> {
  const kings = await fetch(`/kings/${file}.json`)
    .then((response) => (response.ok ? (response.json() as Promise<PackedKing[]>) : undefined))
    .catch(() => undefined);
  if (!kings)
    throw new Error('This king could not be loaded. Check your connection and try again.');
  return kings.map(read);
}
