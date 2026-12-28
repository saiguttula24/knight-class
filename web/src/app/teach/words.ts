import { capital } from '../../../../api/src/chess/words';
import type { PlayedGame } from '../games/game';
import type { Habit, NoteScore, PastChance, Pattern, Pupil, Start } from './contract';
import { type Explained, type Game, isRight, type Move, type Opened } from './course';

export const PATTERN: Record<Pattern, string> = {
  fork: 'fork',
  pin: 'pin',
  'discovered-attack': 'discovered attack',
};

/** 'Fork.' It fills half of the page. */
export const sayPattern = (pattern: Pattern): string => `${capital(PATTERN[pattern])}.`;

// ---------------------------------------------------------------- reading

export const sayReading = (pupil: Pupil, games: number): string =>
  pupil === 'you' ? 'I am reading your games.' : `I am reading ${games} simulated games.`;

/** 'RookieRon, lost', and in a simulated game '31 moves, lost' */
export function sayGame({ from, opponent, result, moves }: PlayedGame): string {
  const isKnown = opponent && from !== 'ours';
  return `${isKnown ? opponent : `${Math.ceil(moves.length / 2)} moves`}, ${result}`;
}

/** Two sentences: '9 chances for a fork.' and what the pupil has made of them */
export function sayCount({ pattern, chances, seen }: Habit, pupil: Pupil): [string, string] {
  const [name, isMe] = [PATTERN[pattern], pupil === 'you'];
  if (chances === 0) return [`No chance for a ${name}.`, 'So I know nothing yet.'];
  if (chances === 1) {
    const what = seen ? (isMe ? 'saw' : 'seen') : 'overlooked';
    return [`1 chance for a ${name}.`, isMe ? `You ${what} it.` : `It was ${what}.`];
  }
  const share = seen === 0 ? 'none' : seen === chances ? 'all of them' : String(seen);
  return [`${chances} chances for a ${name}.`, isMe ? `You saw ${share}.` : `It saw ${share}.`];
}

/** What comes next. The coach promises to try, because nobody can force a chance. */
export const sayGoal = ({ chances }: Habit): string =>
  `I will try to give you one${chances > 0 ? ' more' : ''}. And I have a guess whether you will see it.`;

/** For people who cannot see the dots: '2 chances, 1 seen' */
export function saySeen(chances: PastChance[]): string {
  if (chances.length === 0) return 'No chance';
  const seen = chances.filter(({ wasSeen }) => wasSeen).length;
  return `${chances.length} ${chances.length === 1 ? 'chance' : 'chances'}, ${seen} seen`;
}

/** 'Also in these games: 4 chances for a pin, 2 seen.' */
export function sayOthers(habits: Habit[], goal: Pattern): string {
  const others = habits.filter(({ pattern, chances }) => pattern !== goal && chances > 0);
  const parts = others.map(
    ({ pattern, chances, seen }) =>
      `${chances} ${chances === 1 ? 'chance' : 'chances'} for a ${PATTERN[pattern]}, ${seen} seen`,
  );
  return parts.length ? `Also in these games: ${parts.join('. ')}.` : '';
}

// ---------------------------------------------------------------- the game

/** 'Italian Game, move 6' */
export function sayPlace({ start, moves }: Pick<Game, 'start' | 'moves'>): string {
  const fen = moves.at(-1)?.fen ?? start.fen;
  return `${start.opening}, move ${fen.split(' ')[5]}`;
}

/** What has just happened on the board, for the line below the headline */
export function sayLastMove(moves: Move[], start: Start): string {
  const last = moves.at(-1);
  if (last) return last.by === 'pupil' ? `You played ${last.san}.` : `I played ${last.san}.`;
  const made = Math.ceil(start.moves.length / 2);
  return `The first ${made} moves are made. You have White.`;
}

/** 'I had c7 in mind since move 6. Your knight on c7 attacks …' */
export function sayIdea({ chance, remark, thoughts }: Explained): string {
  if (!chance) return '';
  if (remark) return remark;
  const target = chance.uci.slice(2, 4);
  const others = thoughts.map(({ plan }) => plan?.to !== target).lastIndexOf(true);
  const planned = thoughts.slice(others + 1);
  const since =
    planned.length > 1 ? `I had ${target} in mind since move ${planned[0].number}. ` : '';
  return since + chance.text;
}

/** The date on the note: '28 December 2026, 17:04' */
export function sayWhen(iso: string): string {
  const date = new Date(iso);
  const day = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  return `${day}, ${date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
}

/** Four endings: what was expected, and what has happened */
export function sayEnding(course: Opened): string {
  const { willSee } = course.sealed.note;
  if (isRight(course)) return willSee ? 'I knew that you would see it.' : 'I was right this time.';
  return willSee ? 'I was wrong.' : 'You proved me wrong.';
}

/** 'My notes so far: right 2 times, wrong 1 time.' */
export const sayScore = ({ right, wrong }: NoteScore): string =>
  `My notes so far: right ${times(right)}, wrong ${times(wrong)}.`;

const times = (count: number): string => (count === 1 ? '1 time' : `${count} times`);
