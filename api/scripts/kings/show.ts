// Prints kings to be read by a person who knows chess: the board as the visitor sees it, the slip, the best line and all words.
//
//   npx tsx scripts/kings/show.ts                 the kings that the search likes best, twenty at a time
//   npx tsx scripts/kings/show.ts 20              the next twenty
//   npx tsx scripts/kings/show.ts 12-69 8-41      these ones
//   npx tsx scripts/kings/show.ts daily           what the website has got: first, daily or famous
import { fromMoves } from '../../src/chess';
import { boardOf } from '../../src/chess/board';
import type { Line } from '../../src/contract';
import { unpack } from '../../../web/src/app/kings/pack';
import type { FallenKing } from './finish';
import { Saved, isKingFile, readFirstKing, readKings, type FileKing } from './work';

const PAGE = 20;
const ROWS = [7, 6, 5, 4, 3, 2, 1, 0], COLUMNS = [0, 1, 2, 3, 4, 5, 6, 7];

function drawBoard(fen: string, isWhite: boolean): string[] {
  const board = boardOf(fen);
  const [rows, columns] = isWhite ? [ROWS, COLUMNS] : [[...ROWS].reverse(), [...COLUMNS].reverse()];
  const signOf = (square: number) => {
    const piece = board[square];
    return !piece ? '.' : piece.color === 'white' ? piece.kind.toUpperCase() : piece.kind;
  };
  return [...rows.map((row) => `${row + 1} ${columns.map((column) => signOf(8 * row + column)).join(' ')}`), `  ${columns.map((column) => 'abcdefgh'[column]).join(' ')}`];
}

const sansOf = ({ moves }: Line): string => moves.map(({ san }) => san).join(' ');
const numbered = (ply: number, san: string): string => `${Math.ceil(ply / 2)}${ply % 2 ? '.' : '…'}${san}`;

function show({ id, who, about, game, point, ...found }: FileKing & Partial<FallenKing>): string {
  const { ply, kind, chanceBefore, chanceAfter, facts, words } = unpack(point);
  const { moves } = fromMoves(game.moves);
  if (!facts || !words) return `${id} has no words\n`;
  const { reasons, ways, ease, tryouts = [] } = found;
  const lines = [
    `${id}: ${game.side} plays ${numbered(ply, facts.move.san)}${facts.mark}, ${kind}, ${Math.round(chanceBefore)} to ${Math.round(chanceAfter)}${reasons ? `, ${found.points} points (${reasons.join(', ')})` : ''}`,
    `before: ${moves.slice(Math.max(0, ply - 4), ply - 1).map((move) => numbered(move.ply, move.san)).join(' ')}   after: ${moves.slice(ply, ply + 12).map(({ san }) => san).join(' ')} (${game.ending} after ${moves.length} plies)`,
    `better: ${sansOf(facts.better)} [${facts.better.ideas.map(({ idea }) => idea).join(', ')}] ${facts.better.material ?? ''}`,
    `played: ${sansOf(facts.played)} [${facts.played.ideas.map(({ idea }) => idea).join(', ')}] ${facts.played.material ?? ''}`,
    ...(about ? [`A ${who ? `${who} | ` : ''}${about}`] : []),
    `T ${words.title}  |  H ${words.hint}`,
    `P ${words.problem}`,
    `B ${words.better}`,
    `R ${words.remember}`,
    ...(ways ? [`ways: ${ways.map(([san, chance]) => `${san} ${chance}`).join(', ')}, found at once by ${ease?.join('/')} of 100`] : []),
    ...tryouts.map(({ line, ending, moves: count }) => `rescue in ${count}: ${line.join(' ')} (${ending})`),
    `${facts.balance} ${facts.move.before}`,
  ];
  const board = drawBoard(facts.move.before, game.side === 'white');
  return lines.map((line, index) => `${board[index] ?? ' '.repeat(17)}   ${line}`).join('\n');
}

function choose(wanted: string[]): (FileKing & Partial<FallenKing>)[] {
  const [first = '0'] = wanted;
  if (first === 'first') return [readFirstKing()];
  if (isKingFile(first)) return readKings(first);
  const found = new Saved<FallenKing>('kings').items.filter(({ game }) => game).sort((one, two) => two.points - one.points);
  const start = Number(first);
  return Number.isInteger(start) ? found.slice(start, start + PAGE) : found.filter(({ id }) => wanted.includes(id));
}

for (const king of choose(process.argv.slice(2))) console.log(`${show(king)}\n`);
