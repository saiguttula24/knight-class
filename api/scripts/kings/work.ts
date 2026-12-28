import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PackedKing } from '../../../web/src/app/kings/ours';

const WORK = join(__dirname, 'work');
const WEB = join(__dirname, '../../../web');
const FILES = join(WEB, 'public/kings');
const FIRST = join(WEB, 'src/app/kings/first-king.json');

/** A list on the disk that only grows, one line for every item, so that hours of work survive a stop. */
export class Saved<T> {
  readonly items: T[];
  private readonly file: string;

  constructor(name: string) {
    mkdirSync(WORK, { recursive: true });
    this.file = join(WORK, `${name}.jsonl`);
    const text = existsSync(this.file) ? readFileSync(this.file, 'utf8').trim() : '';
    this.items = text ? text.split('\n').map((line) => JSON.parse(line) as T) : [];
  }

  add(item: T): void {
    this.items.push(item);
    appendFileSync(this.file, `${JSON.stringify(item)}\n`);
  }
}

/** A king as the website reads it */
export type FileKing = PackedKing;
type KingFile = 'daily' | 'famous';
export const isKingFile = (name: string): name is KingFile => name === 'daily' || name === 'famous';

const pathOf = (file: KingFile): string => join(FILES, `${file}.json`);
export const readKings = (file: KingFile): FileKing[] => JSON.parse(readFileSync(pathOf(file), 'utf8')) as FileKing[];

/** One king in a line, so that a change shows which king it was */
export function writeKings(file: KingFile, kings: FileKing[]): void {
  mkdirSync(FILES, { recursive: true });
  writeFileSync(pathOf(file), `[\n${kings.map((king) => JSON.stringify(king)).join(',\n')}\n]\n`);
}

export const readFirstKing = (): FileKing => JSON.parse(readFileSync(FIRST, 'utf8')) as FileKing;
export const writeFirstKing = (king: FileKing): void => writeFileSync(FIRST, `${JSON.stringify(king, null, 2)}\n`);
