import { other } from '../../../../api/src/chess/board';
import { NAME } from '../../../../api/src/chess/words';
import type { PlayedGame } from '../games/game';
import type { ShelfKing } from '../kings/king';
import type { RescueState } from '../rescue/rescue';
import { type TurningPoint, WINNING } from '../rescue/turning-point';
import type { Offer } from './next';
import type { Task } from './task';

const DAY = 24 * 60 * 60 * 1000;

/** 'today', 'yesterday', 'on Tuesday', '3 weeks ago' */
export function sayDay(time: number, now: number): string {
  const days = Math.round((startOfDay(now) - startOfDay(time)) / DAY);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 7) return `on ${new Date(time).toLocaleDateString('en', { weekday: 'long' })}`;
  if (days < 14) return 'last week';
  if (days < 60) return `${Math.round(days / 7)} weeks ago`;
  if (days < 720) return `${Math.round(days / 30)} months ago`;
  return `${Math.round(days / 365)} years ago`;
}

const startOfDay = (time: number): number => new Date(time).setHours(0, 0, 0, 0);

/** 'Against knight_rider, yesterday'. A guest is a king that somebody else has lost. */
export function sayWho(
  { game, isGuest }: Pick<ShelfKing, 'game' | 'isGuest'>,
  now: number,
): string {
  const when = game.playedAt ? sayDay(game.playedAt, now) : '';
  const opponent = sayOpponent(game);
  if (!opponent && isGuest) return "Somebody else's game";
  if (!opponent) return when ? `Your game from ${when.replace(/^on /, '')}` : 'Your game';
  return `Against ${opponent}${when && `, ${when}`}`;
}

/** Empty if nobody knows who it was */
export const sayOpponent = ({ from, opponent }: PlayedGame): string =>
  from === 'here' ? 'the computer' : opponent;

const TITLES: Record<TurningPoint['kind'], string> = {
  winning: 'You were winning here.',
  open: 'You could still save this.',
  slow: 'Here it went wrong.',
  time: 'Your time ran out here.',
};

/** What stands above the board while a king waits to be won back */
export function headline(task: Task, now: number): { title: string; line: string } {
  const { kind, game, point, ours } = task;
  if (kind === 'first') return { title: 'Lost a chess\u00a0game?\nWin it back.', line: '' };
  if (kind === 'recall') return { title: 'This king wobbles.', line: 'Which move saved it?' };
  if (kind === 'own') return { title: TITLES[point.kind], line: sayWho(task, now) };
  return sayGuest(kind, game, ours?.who);
}

/** Whose game it is, for as long as its king is on the board */
export const sayWhose = (task: Task, now: number): string =>
  task.kind === 'recall' ? sayWho(task, now) : headline(task, now).line;

/** The same for a king that is not the visitor's own */
export function sayGuest(
  kind: 'day' | 'famous' | 'friend',
  { side }: PlayedGame,
  who?: string,
): { title: string; line: string } {
  const from = {
    day: 'The king of the day.',
    famous: 'A famous game.',
    friend: 'From a friend.',
  }[kind];
  return { title: 'Can you save this king?', line: who ?? `${from} You play ${NAME[side]}.` };
}

/** Under the end of a rescue: how it was, and why tomorrow is worth a visit. Nobody can lose the very first king. */
export function sayOutcome(kind: Task['kind'], isClean: boolean): string {
  if (kind === 'day') return `${isClean ? 'No wrong move. ' : ''}New king tomorrow.`;
  return isClean && kind !== 'first' ? 'Without one wrong move.' : '';
}

/** If no single move lost the game, there is no mistake to remember, but something else. */
const REMEMBER: Record<TurningPoint['kind'], string> = {
  time: 'Your position was good. Keep some time for the end of the game.',
  slow: 'No single move lost this game. After every move, ask what the other side wants.',
  winning: 'You were still winning when it ended. Look for one more move before you stop.',
  open: 'Nothing was lost yet when it ended. Look for one more move before you stop.',
};
export const sayRemember = ({ words, kind }: TurningPoint): string =>
  words?.remember ?? REMEMBER[kind];

const STANDS: Record<ShelfKing['standing'], string> = {
  down: 'Fallen',
  up: 'Won back',
  wobbling: 'Wobbles',
  firm: 'Stands firm',
};

/** For screen readers and as a tooltip: 'Against knight_rider, yesterday. Fallen, winning until move 23.' */
export function sayKing(king: ShelfKing, now: number): string {
  const { point, standing } = king;
  const until =
    standing === 'down' && point?.kind === 'winning'
      ? `, winning until move ${Math.ceil(point.ply / 2)}`
      : '';
  return `${sayWho(king, now)}. ${STANDS[standing]}${until}.`;
}

const PRAISE = { best: 'The best move.', good: 'Good move.' };

/** What the page says about the move that was just made, or what is to do */
export function sayState(state: RescueState, task: Task, played?: string): string {
  const { phase, praise, stop, help, problem, tooHard } = state;
  const opponent = NAME[other(task.game.side)];
  if (tooHard) return tooHard;
  if (phase === 'checking') return 'Looking at your move.';
  if (phase === 'answering') return `${praise ? PRAISE[praise] : ''} ${opponent} thinks.`.trim();
  if (phase === 'stopped' && stop) return stop.text;
  if (problem) return problem;
  if (help) return help.text;
  if (praise)
    return `${PRAISE[praise]} ${state.good < state.goal - 1 ? 'Go on.' : sayLastStep(task, opponent)}`;
  if (task.kind === 'recall') return `You play ${NAME[task.game.side]}.`;
  if (!played) return `You play ${NAME[task.game.side]}. Your move.`;
  const who = task.kind === 'own' ? 'You' : NAME[task.game.side];
  return `${who} played ${played} here. Find a better move.`;
}

/** Whoever is winning plays until the other one gives up. An open position is saved with one more good move. */
const sayLastStep = ({ point }: Task, opponent: string): string =>
  point.chanceBefore >= WINNING ? `Go on until ${opponent} gives up.` : 'One more.';

const NEXT: Record<Offer['kind'], string> = {
  king: 'Next king',
  day: 'King of the day',
  famous: 'Next king',
  match: 'Play a game here',
};
export const sayNext = ({ kind }: Offer): string => NEXT[kind];

const HELP = ['Help me', 'Which piece?', 'Which move?'];
/** The button for help says what comes next. Undefined if everything has been said. */
export const sayHelp = ({ help }: RescueState): string | undefined => HELP[help?.level ?? 0];
