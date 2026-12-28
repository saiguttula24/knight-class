import type { Color } from '../../contract';
import { nameOf, other } from '../board';
import type { Found } from '../ideas';
import type { Step } from '../study';
import { NAME, PIECE } from '../words';
import type { Told } from './topic';

export type Sentences = (string | undefined | false)[];

export const join = (sentences: Sentences): string => sentences.filter(Boolean).join(' ');
/** Another variant for every moment of a lesson */
export const pick = (variants: string[], index: number): string => variants[index % variants.length] ?? '';
export const lastOf = <T>(items: T[]): T | undefined => items[items.length - 1];

export const mover = (step?: Step): string => PIECE[step?.piece.kind ?? 'p'];
export const victim = (step?: Step): string => PIECE[step?.captured ?? 'p'];
export const from = (step?: Step): string => nameOf(step?.from ?? 0);
export const to = (step?: Step): string => nameOf(step?.to ?? 0);
/** 'pawn on d4'. A pawn that is taken in passing did not stand where the other one goes. */
export function victimOn(step?: Step): string {
  const isInPassing = step?.captured && !step.before[step.to];
  return `${victim(step)} on ${isInPassing ? to(step).charAt(0) + from(step).charAt(1) : to(step)}`;
}

/** What a chance to win means, in words */
export function standing(chance: number, me: Color): string {
  if (chance >= 90) return 'you are winning';
  if (chance >= 70) return 'you are clearly better';
  if (chance >= 57) return 'you are a little better';
  if (chance >= 43) return 'the game is about equal';
  return `${NAME[other(me)]} is ${chance >= 30 ? 'a little better' : chance >= 10 ? 'clearly better' : 'winning'}`;
}

/** The same about the past */
export const wasStanding = (chance: number, me: Color): string => standing(chance, me).replace('you are', 'you were').replace(' is ', ' was ');

export const trappedPiece = (ideas: Found[]): string =>
  /(\w+) on \w\d is attacked and has no safe square/.exec(ideas.find(({ idea }) => idea === 'trapped-piece')?.text ?? '')?.[1] ?? 'piece';

/** What makes a checkmate special: the back row, a double check, or a king without room */
export const mateStory = ({ ideas }: Told): string | undefined =>
  ideas.find(({ idea, text }) => idea === 'back-rank' || idea === 'double-check' || /has no room/.test(text))?.text;
