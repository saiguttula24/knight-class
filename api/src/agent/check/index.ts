import type { MomentFacts } from '../../contract';
import type { Scene } from '../scene';
import { splitSentences } from '../text';
import { checkCastling, checkPlaces } from './board';
import { checkChecks, checkForcedKing, checkIdeas, checkMate } from './ideas';
import { readSentence } from './language';
import { checkMoves } from './moves';
import { checkAttacks, checkCaptures, checkMeantPlaces, checkProtection, checkTools } from './relations';
import { checkBalance, checkChances, checkMaterial, checkTrades, checkVerdicts } from './result';
import { readStatement, TAKES, type Field } from './statement';
import { checkTopic } from './topic';

export { isIdle } from './idle';
export type { Field } from './statement';

// The heart of the project: decides whether the engine and the rules support what the AI wrote. No AI takes part in this.
//
//   1. Moves      Every move stands in a line of the engine, with the right side and the right number.
//   2. Board      Pieces stand, attack, protect and take as the text says, at some point of these lines.
//   3. Ideas      A fork, a pin or a mate has a name only if the code found it in a line.
//   4. Result     Who wins what, who is better and which move is good agrees with the engine.
//   5. Topic      Only this game, in plain words, without numbers of the engine and without guesses about the players.
//
// What it does not understand, it lets pass. The reasons are shown to visitors.

const LONGEST_SENTENCE = 260;

/** A sentence and what is wrong with it */
export interface Checked {
  text: string;
  problems: string[];
}

/** Checks a text sentence by sentence. `about` is the move that it is about, in case it begins with "It". */
export function checkText(text: string, scene: Scene, field: Field, about = ''): Checked[] {
  const sentences = splitSentences(text);
  return sentences.map((sentence, index) => ({ text: sentence, problems: findProblems(sentence, scene, field, [about, ...sentences.slice(0, index)]) }));
}

/** What is wrong with a sentence, one reason for each problem. Empty if the lines of the engine support it. `earlier` are the sentences before it. */
export function findProblems(original: string, scene: Scene, field: Field, earlier: string[] = []): string[] {
  if (original.length > LONGEST_SENTENCE) return ['This sentence is too long.'];
  const statement = readStatement(original, field === 'hint' ? pickMoment(scene, original) : scene, earlier);
  const problems = [
    ...checkMoves(statement), ...checkPlaces(statement), ...checkCaptures(statement), ...checkTools(statement), ...checkMeantPlaces(statement), ...checkAttacks(statement), ...checkProtection(statement), ...checkCastling(statement),
    ...checkIdeas(statement), ...checkChecks(statement, field), ...checkForcedKing(statement, field), ...checkMate(statement),
    ...checkMaterial(statement), ...checkTrades(statement), ...checkBalance(statement), ...checkChances(statement), ...checkVerdicts(statement),
    ...checkTopic(statement, field),
  ];
  return [...new Set(problems)];
}

/** A hint is about the board that the pupil sees, before the move. 'After h3' it is also about the position after this move. */
function pickMoment(scene: Scene, hint: string): Scene {
  const named = /\b(?:after|if|when|once|with)\b/i.test(hint) ? readSentence(hint, scene).moves.flatMap(({ steps }) => steps.map(({ after }) => after)) : [];
  return { ...scene, positions: scene.positions.filter(({ board, rest }) => (rest[0]?.isFirst && rest[0].before === board) || named.includes(board)) };
}

/** Whether a question tells the pupil the answer */
export function givesAway(text: string, { better }: MomentFacts, scene: Scene): boolean {
  const [best] = scene.steps.filter(({ line, isFirst }) => line === better && isFirst);
  if (!best) return false;
  const { text: words, moves, nouns } = readSentence(text, scene);
  if (moves.some(({ steps }) => steps.some(({ move }) => move.uci === best.move.uci && move.before === best.move.before))) return true;
  if (text.toLowerCase().includes(best.move.uci.slice(2, 4)) || (best.move.san.startsWith('O') && /\bcastl/.test(words))) return true;
  // 'Can your knight take the queen?'
  const names = nouns.map(({ kind }) => kind);
  return !!best.captured && TAKES.test(words) && names.includes(best.captured) && (names.includes(best.piece.kind) || !names.some((kind) => kind !== best.captured));
}
