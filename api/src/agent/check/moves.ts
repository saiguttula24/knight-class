import type { Color } from '../../contract';
import { NAME } from '../../chess/words';
import { findActor } from './language';
import { findAll, type Statement } from './statement';

const PLAYS = /^(?:'s)?(?:\s|\b(?:can|could|will|would|should|must|may|might|now|then|also|simply|just|has|have|had|to|wants?|needs?|answers?|answered|repl(?:y|ies|ied)|responds?|plays?|played|playing|continues?|goes|chose|chooses?|considered|tr(?:y|ies|ied)|with|by|strikes|recaptures|captures|takes|wins|mates|threatens?|even|still|back|first|the move|move)\b)*$/;

export function checkMoves(statement: Statement): string[] {
  const { moves, text, scene } = statement;
  const numbers = new Set(scene.steps.map(({ number }) => number));
  return [
    ...moves.flatMap(({ text: written, san, number, steps, start }) => {
      const [step] = steps;
      if (!step) return [`${san} is in none of the lines that the engine looked at here.`];
      if (number && !steps.some((known) => known.number === number)) return [`${step.move.san} is move ${step.number}, not move ${number}.`];
      if (/#/.test(written) && !steps.some(({ move }) => move.san.endsWith('#'))) return [`${step.move.san} is not checkmate.`];
      if (/\+/.test(written) && !steps.some(({ move }) => /[+#]$/.test(move.san))) return [`${step.move.san} is not a check.`];
      const actor = findActor(statement, start) ?? findOwner(text, start);
      if (!actor || !PLAYS.test(text.slice(actor.end, start)) || steps.some(({ color }) => color === actor.color)) return [];
      return [`${step.move.san} is a move for ${NAME[step.color]}, not for ${NAME[actor.color]}.`];
    }),
    ...findAll(statement, /\bmove (?:number )?(\d+)\b/).filter(({ match }) => !numbers.has(Number(match[1]))).map(({ match }) => `Nothing here is about move ${match[1]}.`),
  ];
}

/** "White's Nb5" */
function findOwner(text: string, end: number): { color: Color; end: number } | undefined {
  const [whole, color] = /\b(white|black)'s $/.exec(text.slice(0, end)) ?? [];
  return whole ? { color: color as Color, end } : undefined;
}
