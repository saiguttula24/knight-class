import { other } from '../../chess/board';
import type { Scene } from '../scene';
import { findActor, isNegated } from './language';
import { findAll, isMovedBy, isShown, readStatement, TAKES, type Field } from './statement';
import { findSubject } from './subject';

/** 'You keep the position equal.' */
const ONLY_JUDGES = /^(?:this |it |that |the \w+ |you |now |then |and |so )*(?:keeps?|stays?|is|are|remains?|holds?|makes?|leaves?) (?:(?:you|the|your|a|an|this|position|game|balance|move|still|about|roughly|more or less|very|much) )*(?:equal|balanced|level|even|better|fine|good|okay|strong|great|solid)(?: (?:position|game|move|for you))?[.!]?$/;
/** Advice has its own place in the lesson, and the code writes it. */
const ADVISES = /^(?:don't|do not|never|always|remember|be careful|watch out|make sure|try to|avoid)\b/;

/** Whether a sentence is not wrong, but tells the pupil nothing about the reason. Such sentences are left out. */
export function isIdle(text: string, scene: Scene, field: Field): boolean {
  const statement = readStatement(text, scene, []);
  if (ADVISES.test(statement.text)) return true;
  if (field !== 'better') return false;
  return ONLY_JUDGES.test(statement.text) || onlyHelpsOtherSide(statement);
}

/** 'Then the knight can take on f6 with check', if that is a move of the other side: no reason to play the better move */
function onlyHelpsOtherSide(statement: ReturnType<typeof readStatement>): boolean {
  const { text, scene, side } = statement;
  if (/\b(?:but|only|even if|cannot|can't|you|your)\b/.test(text)) return false;
  return findAll(statement, new RegExp(`${TAKES.source}|\\bgives? (?:a )?check\\b|\\bchecks\\b`)).some(({ start, end }) => {
    if (isNegated(statement, start)) return false;
    const { pieces } = findSubject(statement, start), actor = findActor(statement, start)?.color, square = /^ on ([a-h][1-8])\b/.exec(text.slice(end))?.[1];
    const steps = scene.steps.filter((step) => (step.captured || /[+#]$/.test(step.move.san)) && isShown(actor, step.color)
      && (pieces.length === 0 || pieces.some((piece) => isMovedBy(step, piece))) && (!square || step.move.uci.slice(2, 4) === square));
    return steps.length > 0 && steps.every(({ color }) => color === other(side));
  });
}
