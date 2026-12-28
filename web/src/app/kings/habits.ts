import type { Topic } from '../../../../api/src/chess/lesson/topic';
import type { KeptKing } from './memory';

export interface Habit {
  /** 'A piece left in danger' */
  text: string;
  /** In so many games it was the reason, */
  count: number;
  /** out of so many that were lost */
  of: number;
}

/** Fewer games can be bad luck. */
const ENOUGH = 4;

const DANGER = 'A piece left in danger';
const ANSWER = 'An answer that wins something';
const CAPTURE = 'A capture that cost too much';
const KING = 'A king that was not safe';
const TRICK = 'A fork, a pin or another trick';
const CHANCE = 'A chance that was not taken';
const CLOCK = 'The clock, with the game still open';

/** A topic that is missing here only says that there was a better move. That helps nobody to change a habit. */
const WORDS: Partial<Record<Topic, string>> = {
  'ignored-danger': DANGER,
  'unsafe-square': DANGER,
  'left-post': DANGER,
  'opened-line': DANGER,
  'trapped-piece': DANGER,
  'lost-material': ANSWER,
  'bad-trade': CAPTURE,
  'doubtful-gain': CAPTURE,
  'no-take-back': 'Something taken and not taken back',
  'ignored-mate': KING,
  'allowed-mate': KING,
  'back-rank': KING,
  fork: TRICK,
  skewer: TRICK,
  pin: TRICK,
  'discovered-attack': TRICK,
  'removes-defender': TRICK,
  promotion: 'A pawn that got through',
  'missed-mate': CHANCE,
  'missed-win': CHANCE,
};

/** What the lost games of the visitor have in common, the most frequent reason first */
export function findHabits(kings: KeptKing[]): Habit[] {
  const lost = kings.filter(
    ({ game, look, isGuest }) => game.result === 'lost' && look === 'ready' && !isGuest,
  );
  const counts = new Map<string, number>();
  for (const { point, topic } of lost) {
    const text = point?.kind === 'time' ? CLOCK : topic && WORDS[topic];
    if (text) counts.set(text, (counts.get(text) ?? 0) + 1);
  }
  return [...counts]
    .filter(([, count]) => count >= ENOUGH)
    .sort(([, a], [, b]) => b - a)
    .map(([text, count]) => ({ text, count, of: lost.length }));
}
