/**
 * Does the opponent that plays to teach get its pupils to the chance? Simulated pupils of three strengths play against it.
 *
 *   npx tsx scripts/teach/measure.ts play 0 4 20 part-0.jsonl     the first of four parts of 20 games for each pattern and rating
 *   npx tsx scripts/teach/measure.ts normal 0 4 20 normal-0.jsonl the same games against an opponent that has no plan
 *   npx tsx scripts/teach/measure.ts sum part-*.jsonl             the table
 *   npx tsx scripts/teach/measure.ts show part-0.jsonl 3          three games, move by move, with the thoughts
 */
import { appendFileSync, readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { chooseMove, strengthOf } from '../../../web/src/app/rescue/opponent';
import type { Chance, Compare, Pattern, Thought } from '../../../web/src/app/teach/contract';
import { MOST_MOVES } from '../../../web/src/app/teach/course';
import { createOpponent } from '../../../web/src/app/teach/opponent';
import { hasPurpose, looseOf, stepOf } from '../../../web/src/app/teach/opponent/options';
import { findChance, pointsOf } from '../../../web/src/app/teach/opponent/sight';
import { chanceFrom } from '../../../web/src/app/teach/opponent/words';
import { chanceIn } from '../../../web/src/app/teach/reader/chance';
import { PATTERNS } from '../../../web/src/app/teach/reader/habits';
import { createEngine } from '../kings/engine';
import { createRandom } from '../kings/random';

const RATINGS = [800, 1200, 1600];
/** So many moves the pupil makes at most, as in the course on the page. */
const LONGEST = MOST_MOVES;
/** The engine stops at a depth and not at a time, so a slow computer gets the same numbers. */
const NO_LIMIT = 60_000;

/** The move that gives the chance, judged by looks that the opponent itself did not have */
interface Offer {
  /** What it gives away, in hundredths of a pawn: a look 14 half-moves deep, before and after it */
  cost: number;
  /** The same by a look that is only two half-moves deep */
  firstSight: number;
  /** It is good for something, and nothing can simply be taken after it. That is how a person looks first. */
  looksFine: boolean;
  /** The deep look finds the same chance. */
  isConfirmed: boolean;
}

interface PlayedGame {
  pattern: Pattern;
  rating: number;
  opening: string;
  start: string[];
  /** SAN, the pupil begins */
  moves: string[];
  thoughts: Thought[];
  /** Milliseconds for every move of the opponent */
  times: number[];
  chance?: Chance;
  offer?: Offer;
}

/** A move of the opponent, and the chance that it gives */
interface Answer {
  uci: string;
  thought?: Thought;
  chance?: Chance;
}

async function play(compare: Compare, pattern: Pattern, rating: number, game: number, isTeaching: boolean): Promise<PlayedGame> {
  // Another first number gives other games.
  const random = createRandom(141_650_939 * (game + 1) + 31 * rating + PATTERNS.indexOf(pattern));
  const strength = strengthOf(rating);
  const opponent = createOpponent(compare, random);
  const { opening, moves: start, fen } = opponent.begin(pattern);
  const played: PlayedGame = { pattern, rating, opening, start, moves: [], thoughts: [], times: [] };
  const chess = new Chess(fen);
  const move = (uci: string) => played.moves.push(chess.move(uci).san);
  /** As people of this strength play, each side for itself */
  const chooseNormally = async (position: string): Promise<string> => {
    const seen = await compare(position, { lines: 60, depth: strength.depth, isFresh: true, time: NO_LIMIT });
    return chooseMove(position, seen, strength, random).line[0];
  };
  /** The opponent without a plan. If its move gives a chance, that is luck. */
  const answerNormally = async (position: string): Promise<Answer> => {
    const uci = await chooseNormally(position);
    const { after } = stepOf(position, uci).move;
    const seen = await findChance(compare, after, pattern);
    return { uci, ...(seen && { chance: chanceFrom(after, seen) }) };
  };
  while (played.times.length < LONGEST) {
    move(await chooseNormally(chess.fen()));
    if (chess.isGameOver()) break;

    const before = chess.fen();
    const begun = performance.now();
    const { uci, thought, chance }: Answer = await (isTeaching ? opponent.reply(before) : answerNormally(before));
    played.times.push(Math.round(performance.now() - begun));
    if (thought) played.thoughts.push(thought);
    move(uci);
    if (chance) return { ...played, chance, offer: await weigh(compare, before, uci, chance) };
    if (chess.isGameOver()) break;
  }
  return played;
}

async function weigh(compare: Compare, before: string, uci: string, { pattern, uci: use }: Chance): Promise<Offer> {
  const step = stepOf(before, uci);
  const { after } = step.move;
  const deep = { depth: 14, isFresh: true, time: NO_LIMIT };
  const [best] = await compare(before, { lines: 1, ...deep });
  const answers = await compare(after, { lines: 2, ...deep });
  const glance = await compare(before, { lines: 80, depth: 2, isFresh: true, time: NO_LIMIT });
  const own = glance.find(({ line }) => line[0] === uci) ?? glance[glance.length - 1];
  return {
    cost: pointsOf(answers[0].score) - pointsOf(best.score),
    firstSight: pointsOf(own.score) - pointsOf(glance[0].score),
    looksFine: hasPurpose(step) && looseOf(step.after) <= 1,
    isConfirmed: chanceIn(after, answers) === pattern && answers[0].line[0] === use,
  };
}

async function playPart(isTeaching: boolean, [part, parts, games]: number[], file: string): Promise<void> {
  const engine = createEngine();
  const compare: Compare = (fen, options) => engine.compare(fen, options);
  let count = 0;
  for (let game = 0; game < games; game++) {
    for (const pattern of PATTERNS) {
      for (const rating of RATINGS) {
        if (count++ % parts !== part) continue;
        appendFileSync(file, `${JSON.stringify(await play(compare, pattern, rating, game, isTeaching))}\n`);
      }
    }
  }
  engine.close();
}

// ---------------------------------------------------------------- the report

const read = (files: string[]): PlayedGame[] =>
  files.flatMap((file) => readFileSync(file, 'utf8').trim().split('\n').map((line) => JSON.parse(line) as PlayedGame));

/** The value that `share` of all values do not exceed: 0.5 for the median */
const at = (share: number, values: number[]): number => [...values].sort((a, b) => a - b)[Math.floor(share * (values.length - 1))];
const percent = <T>(all: T[], isTrue: (one: T) => boolean): string =>
  all.length === 0 ? '-' : `${Math.round((100 * all.filter(isTrue).length) / all.length)}%`;

/** In hundredths of a pawn: a loss that nobody sees at first sight */
const LITTLE = 80;

const COLUMNS: [name: string, value: (games: PlayedGame[], offers: Offer[]) => string][] = [
  ['games', (games) => String(games.length)],
  ['chance', (games) => percent(games, ({ offer }) => !!offer)],
  ['before move', (games) => String(at(0.5, games.flatMap(({ offer, times }) => (offer ? [times.length + 1] : []))) ?? '-')],
  ['costs', (_, offers) => (offers.length === 0 ? '-' : (at(0.5, offers.map(({ cost }) => cost)) / 100).toFixed(1))],
  ['looks fine', (_, offers) => percent(offers, ({ looksFine }) => looksFine)],
  ['at depth 2', (_, offers) => percent(offers, ({ firstSight }) => firstSight <= LITTLE)],
  ['confirmed', (_, offers) => percent(offers, ({ isConfirmed }) => isConfirmed)],
  ['ms', (games) => String(at(0.5, games.flatMap(({ times }) => times)))],
  ['ms, 95%', (games) => String(at(0.95, games.flatMap(({ times }) => times)))],
];

function sum(files: string[]): void {
  const all = read(files);
  const groups: [string, PlayedGame[]][] = PATTERNS.flatMap((pattern) => {
    const games = all.filter((game) => game.pattern === pattern);
    const byRating = RATINGS.map((rating): [string, PlayedGame[]] => [`${pattern}, ${rating}`, games.filter((game) => game.rating === rating)]);
    return [...byRating, [`${pattern}, all`, games]];
  });
  const print = (name: string, cells: string[]) => console.log(name.padEnd(24), ...cells.map((cell) => cell.padStart(11)));
  print('', COLUMNS.map(([name]) => name));
  for (const [name, games] of [...groups, ['everything', all] as [string, PlayedGame[]]]) {
    const offers = games.flatMap(({ offer }) => (offer ? [offer] : []));
    if (games.length > 0) print(name, COLUMNS.map(([, value]) => value(games, offers)));
  }
}

function show(file: string, count: number): void {
  for (const { pattern, rating, opening, start, moves, thoughts, times, chance, offer } of read([file]).slice(0, count)) {
    console.log(`\n${pattern}, pupil ${rating}, ${opening}: ${start.join(' ')}`);
    for (const [index, { number, san, kind, hope, text }] of thoughts.entries()) {
      console.log(`  ${number}. ${moves[2 * index]} ${san}  (${kind}, ${hope}%, ${times[index]} ms)  ${text}`);
    }
    console.log(chance ? `  ${chance.san}: ${chance.text} ${chance.prize ?? ''} The offer costs ${offer!.cost / 100}.` : '  No chance.');
  }
}

async function main([command, ...rest]: string[]): Promise<void> {
  if (command === 'play' || command === 'normal') await playPart(command === 'play', rest.slice(0, 3).map(Number), rest[3]);
  else if (command === 'sum') sum(rest);
  else if (command === 'show') show(rest[0], Number(rest[1]));
  else console.log('play or normal <part> <parts> <games> <file>, sum <files>, or show <file> <count>');
}

void main(process.argv.slice(2));
