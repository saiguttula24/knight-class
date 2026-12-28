// Makes the fallen kings of ours: the king of the day, the kings from famous games and the first king that a visitor sees.
// Nobody real has played the games of the daily kings. The engine plays them against itself, as weak as people are.
//
//   npx tsx scripts/kings/make.ts                 everything that is not done yet
//   npx tsx scripts/kings/make.ts --minutes=9     stops after about nine minutes, and the next call goes on
//   npx tsx scripts/kings/show.ts                 what it has found, to be read by a person who knows chess
//
// The work is saved in scripts/kings/work. Without that folder it begins again and finds the same kings. That takes about two
// hours, less on a computer that has nothing else to do.
import type { Engine } from '../../../web/src/app/engine/engine';
import { pack } from '../../../web/src/app/kings/pack';
import { lookAtMove } from '../../../web/src/app/rescue/turning-point';
import { beautyOf } from './beauty';
import { CHOSEN } from './chosen';
import { createEngine } from './engine';
import { finish, type FallenKing } from './finish';
import { FAMOUS, FIRST, readKnown, type KnownGame } from './known';
import { NO_LIMIT } from './people';
import { createRandom } from './random';
import { playAndSearch, type Find, type MadeGame } from './search';
import { Saved, writeFirstKing, writeKings, type FileKing } from './work';

const GAMES = 600;
/** Finds with fewer points are not worth the time. */
const LEAST_POINTS = 45;
const MOST_OF_A_GAME = 3;
/** Half-moves: closer finds of one game are about the same thing. */
const CLOSE = 6;
/** So many steps the website draws if nobody says something else. A forced checkmate in two moves needs fewer. */
const USUAL_GOAL = 3;
/** There is more time than on the website, and nobody corrects a mistake here. */
const DEPTH_FOR_KNOWN_GAMES = 20;

const [, minutes = Infinity] = /^--minutes=(\d+)$/.exec(process.argv[2] ?? '') ?? [];
const end = performance.now() + Number(minutes) * 60_000;
const isTimeOver = () => performance.now() > end;

const games = new Saved<MadeGame>('games');
const kings = new Saved<FallenKing | { id: string }>('kings');

async function searchGames(engine: Engine): Promise<void> {
  while (games.items.length < GAMES && !isTimeOver()) {
    const game = await playAndSearch(games.items.length + 1, engine);
    games.add(game);
    console.log(`game ${game.id}: ${game.finds.length} finds`);
  }
}

/** The best finds of a game, and never the same idea twice */
function chooseFinds(game: MadeGame): Find[] {
  const rated = game.finds.map((find) => ({ find, points: beautyOf(game, find).points })).sort((one, two) => two.points - one.points);
  const chosen: Find[] = [];
  for (const { find, points } of rated) {
    const isKnown = chosen.some(({ ply, best }) => best.line[0] === find.best.line[0] || Math.abs(ply - find.ply) < CLOSE);
    if (points >= LEAST_POINTS && !isKnown && chosen.length < MOST_OF_A_GAME) chosen.push(find);
  }
  return chosen;
}

async function finishKings(engine: Engine): Promise<void> {
  const known = new Set(kings.items.map(({ id }) => id));
  for (const game of games.items) {
    for (const find of chooseFinds(game).filter(({ id }) => !known.has(id))) {
      if (isTimeOver()) return;
      const king = await finish(game, find, engine);
      kings.add(king ?? { id: find.id });
      console.log(`king ${find.id}: ${king ? `${king.points} points, stands after ${king.tryouts.map(({ moves }) => moves).join(' or ')} moves` : 'was not lost'}`);
    }
  }
}

function writeDaily(): void {
  const found = new Map(kings.items.map((king) => [king.id, king]));
  writeKings('daily', CHOSEN.map(([id, about]): FileKing => {
    const king = found.get(id);
    if (!king || !('game' in king)) throw new Error(`There is no king ${id} any more. Choose another one in chosen.ts.`);
    const { game, point } = king, { score } = point.best;
    const movesToMate = 'mate' in score ? Math.abs(score.mate) : Infinity;
    return { id, about, goal: movesToMate < USUAL_GOAL ? movesToMate : undefined, game, point };
  }));
}

async function lookAt(known: KnownGame, engine: Engine): Promise<FileKing> {
  const { id, who, about, goal, ply } = known, game = readKnown(known);
  const look = (fen: string) => engine.evaluate(fen, { depth: DEPTH_FOR_KNOWN_GAMES, time: NO_LIMIT });
  const point = await lookAtMove(game, ply, look, { signal: new AbortController().signal });
  return { id, who, about, goal, game, point: pack(point) };
}

async function run(): Promise<void> {
  // The opponent of a rescue plays by chance. Here it is the same chance every time.
  Math.random = createRandom(1);
  const engine = createEngine();
  try {
    await searchGames(engine);
    await finishKings(engine);
    if (isTimeOver()) return console.log('The time is over. Call it again, and it goes on.');
    writeDaily();
    const famous: FileKing[] = [];
    for (const game of FAMOUS) famous.push(await lookAt(game, engine));
    writeKings('famous', famous);
    writeFirstKing(await lookAt(FIRST, engine));
  } finally {
    engine.close();
  }
}

void run();
