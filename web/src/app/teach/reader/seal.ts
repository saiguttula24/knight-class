import type { Note, SealedNote } from '../contract';

const SECRET_BYTES = 16;

/**
 * The exact text behind the seal, in one line: 'when | who | pattern | prediction | words of the note | secret'.
 * Anybody can put it through SHA-256 and compare. This is the only place that knows how it is written.
 */
export function sealedText({ note, secret }: Pick<SealedNote, 'note' | 'secret'>): string {
  const { writtenAt, pupil, pattern, willSee, text } = note;
  const prediction = willSee ? 'will see it' : 'will overlook it';
  return [writtenAt, pupil, pattern, prediction, text, secret].join(' | ');
}

/** Two notes with the same words get different seals, because every note has a secret of its own. */
export async function seal(note: Note): Promise<SealedNote> {
  const secret = toHex(crypto.getRandomValues(new Uint8Array(SECRET_BYTES)));
  return { note, secret, seal: await sha256(sealedText({ note, secret })) };
}

/** Calculates the seal again. False if a single letter of the note is different now. */
export const isUntouched = async (sealed: SealedNote): Promise<boolean> =>
  (await sha256(sealedText(sealed))) === sealed.seal;

/** The beginning of a seal, short enough to remember: '7F3A 91C2' */
export const shortSeal = (seal: string): string => `${seal.slice(0, 4)} ${seal.slice(4, 8)}`;

async function sha256(text: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return toHex(new Uint8Array(hash));
}

const toHex = (bytes: Uint8Array): string =>
  [...bytes].map((byte) => byte.toString(16).padStart(2, '0').toUpperCase()).join('');
