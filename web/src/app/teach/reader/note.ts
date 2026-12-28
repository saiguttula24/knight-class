import type { Habit, Note, Pattern, Pupil } from '../contract';

export interface NoteOptions {
  pupil: Pupil;
  habits: Habit[];
  pattern: Pattern;
  now: Date | number;
  /** So many games were read. Without it, the note says 'in your last games'. */
  games?: number;
}

/** Whoever saw at least this share of the chances will see the next one: 'about half' */
const ABOUT_HALF = 0.45;
/** With fewer chances than this, the note says that it is a guess. */
const ENOUGH = 3;

const NAME: Record<Pattern, string> = {
  fork: 'fork',
  pin: 'pin',
  'discovered-attack': 'discovered attack',
};

interface Person {
  /** At the beginning of a sentence */
  name: string;
  they: string;
  their: string;
}
const PERSON: Record<Pupil, Person> = {
  you: { name: 'You', they: 'you', their: 'your' },
  practice: { name: 'The practice player', they: 'it', their: 'its' },
};

/** What the coach expects of the next game. Only the numbers decide, so it can turn out wrong. */
export function writeNote({ pupil, habits, pattern, now, games }: NoteOptions): Note {
  const habit = habits.find((one) => one.pattern === pattern) ?? { pattern, chances: 0, seen: 0 };
  const willSee = habit.chances > 0 && habit.seen / habit.chances >= ABOUT_HALF;
  const person = PERSON[pupil];
  const name = NAME[pattern];
  const prediction = willSee ? `will see the ${name}` : `will overlook the ${name} at first`;
  const count = games === 1 ? 'game' : games ? `${games} games` : 'games';
  return {
    pupil,
    pattern,
    willSee,
    text: `${person.name} ${prediction}. ${sayWhy(habit, person, `${person.their} last ${count}`)}`,
    writtenAt: new Date(now).toISOString(),
  };
}

/** `period` is 'your last 12 games'. */
function sayWhy({ pattern, chances, seen }: Habit, { they }: Person, period: string): string {
  const name = NAME[pattern];
  if (chances === 0) {
    return `This is only a guess, because I found no chance for a ${name} in ${period}.`;
  }
  const isGuess = chances < ENOUGH;
  const had = `${isGuess ? 'only ' : ''}${chances === 1 ? 'one chance' : `${chances} chances`}`;
  const past = `In ${period} ${they} had ${had} for a ${name}, and ${they} ${sayResult(chances, seen)}.`;
  return isGuess ? `${past} So this is not much more than a guess.` : past;
}

function sayResult(chances: number, seen: number): string {
  const all = chances === 1 ? 'it' : chances === 2 ? 'both of them' : 'all of them';
  if (seen === 0) return `overlooked ${all}`;
  return `saw ${seen === chances ? all : seen}`;
}
