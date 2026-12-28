// Makes the twelve games of the practice player, for visitors without an account.
//
//   npx tsx scripts/teach/practice.ts        about ten minutes, and the same games every time
//
// Two beginners play against each other, both with the strength that the opponent of the website has at a rating of 1000.
// The reader of the website looks at every game from both sides and finds the chances. Nobody picks a game by hand, and
// nobody changes one. The rules: the practice player gets the games in the order in which they were played. A game is taken
// if it fits a place in the list below that is still free, for White if it fits both sides.
//
// So the mix is ours, not a result: the practice player has a clear weakness, because the page is about finding one. In all
// 207 games that were needed, both players together saw 15 of 21 chances for a fork.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Color } from '../../src/contract';
import type { Engine } from '../../../web/src/app/engine/engine';
import { seenBy, type FinishedGame } from '../../../web/src/app/games/side';
import type { PastChance, Pattern } from '../../../web/src/app/teach/contract';
import type { PackedGame } from '../../../web/src/app/teach/reader/practice';
import { readGames } from '../../../web/src/app/teach/reader/read';
import { createEngine } from '../kings/engine';
import { playGame } from './practice-play';

const FILE = join(__dirname, '../../../web/src/app/teach/reader/practice-games.json');

/** What happens in a game, for one of its players */
type Kind = 'overlooked fork' | 'seen fork' | 'pin' | 'discovered attack';
const PLACES: Record<Kind, number> = {
  'overlooked fork': 6,
  'seen fork': 2,
  pin: 2,
  'discovered attack': 2,
};

function kindOf(chances: PastChance[]): Kind | undefined {
  const has = (pattern: Pattern) => chances.some((chance) => chance.pattern === pattern);
  if (has('fork')) {
    const isOverlooked = chances.some(({ pattern, wasSeen }) => pattern === 'fork' && !wasSeen);
    return isOverlooked ? 'overlooked fork' : 'seen fork';
  }
  return has('pin') ? 'pin' : has('discovered-attack') ? 'discovered attack' : undefined;
}

async function findChances(game: FinishedGame, side: Color, engine: Engine): Promise<PastChance[]> {
  // Only the chances count here. With scores that are there already, the engine does not have to draw the line.
  const scores = game.moves.map(() => ({ cp: 0 }));
  const played = { id: '', from: 'ours' as const, ...seenBy(side, game), scores };
  const [read] = await readGames([played], (fen, options) => engine.compare(fen, options));
  return read.chances;
}

async function run(): Promise<void> {
  const engine = createEngine();
  const free = { ...PLACES };
  const chosen: PackedGame[] = [];
  const all: PastChance[] = [];
  let number = 0;
  while (Object.values(free).some((places) => places > 0)) {
    const game = await playGame(++number, engine);
    let isTaken = false;
    for (const side of ['white', 'black'] as const) {
      const chances = await findChances(game, side, engine);
      all.push(...chances);
      const kind = kindOf(chances);
      if (isTaken || !kind || free[kind] === 0) continue;
      isTaken = true;
      free[kind]--;
      const { result, ending, moves } = seenBy(side, game);
      chosen.push({ side, result, ending, moves: moves.join(' ') });
      console.log(`game ${number} for ${side}: ${kind}`);
    }
  }
  engine.close();
  writeFileSync(FILE, `[\n${chosen.map((game) => `  ${JSON.stringify(game)}`).join(',\n')}\n]\n`);
  console.log(`${number} games were played, and these chances were in them, for both players together:`);
  for (const pattern of ['fork', 'pin', 'discovered-attack']) {
    const chances = all.filter((chance) => chance.pattern === pattern);
    console.log(`  ${pattern}: ${chances.length}, seen ${chances.filter(({ wasSeen }) => wasSeen).length}`);
  }
}

void run();
