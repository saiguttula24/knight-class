// The answers of both sites and pasted games are texts from strangers. Only what has the right shape gets through here.

export type Fields = Readonly<Record<string, unknown>>;

export const fields = (value: unknown): Fields =>
  typeof value === 'object' && value !== null ? (value as Fields) : {};
export const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
export const text = (value: unknown): string => (typeof value === 'string' ? value : '');
export const number = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

/** A whole number with at most four digits, because the link to a king has no room for more */
export const ratingOf = (value: unknown): number | undefined =>
  Number.isInteger(value) && Number(value) > 0 && Number(value) < 10_000
    ? Number(value)
    : undefined;

/** What players can be called on both sites */
export const isName = (value: string): boolean => /^[\w-]{2,30}$/.test(value);

/** Safe to show: letters, digits, space, dot, hyphen and underscore, at most 40 characters */
export const cleanName = (value: string): string =>
  value
    .normalize('NFC')
    .replace(/[^\p{L}\p{N} ._-]/gu, '')
    .replace(/ +/g, ' ')
    .trim()
    .slice(0, 40)
    .trim();
