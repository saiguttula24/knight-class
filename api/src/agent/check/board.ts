import { NAME } from '../../chess/words';
import { findActor, isNegated, isPossibility, type Noun } from './language';
import { describe, findAll, findPieces, isShown, type Statement } from './statement';

/** Every piece has to be there. One that the text moves somewhere may also arrive in a later position. */
export function checkPlaces({ nouns, scene: { positions, boards } }: Statement): string[] {
  const isThere = (noun: Noun) => (noun.hasMoved ? boards : positions.map(({ board }) => board)).some((board) => findPieces(board, noun).length > 0);
  return nouns.filter((noun) => noun.kind && !isThere(noun)).map((noun) => `There is no ${describe(noun)} at ${boards.length > positions.length ? 'this moment' : 'any point of these lines'}.`);
}

const CASTLES = /\bcastl(?:es?|ing)\b/;

export function checkCastling(statement: Statement): string[] {
  const { scene, text } = statement;
  return findAll(statement, CASTLES).filter(({ start }) => !isNegated(statement, start)).flatMap(({ match: [word], start }) => {
    const actor = findActor(statement, start)?.color, isDone = scene.steps.some(({ move, color }) => move.san.startsWith('O') && isShown(actor, color));
    // The third part of the notation tells who may still castle: 'KQkq'
    const isAllowedTo = scene.steps.some(({ move }) => /[KQkq]/.test((move.before.split(' ')[2] ?? '').replace(actor === 'white' ? /[kq]/g : actor === 'black' ? /[KQ]/g : '', '')));
    if (isDone || (isAllowedTo && (word !== 'castles' || isPossibility(statement, start) || /\bright to castle\b/.test(text)))) return [];
    return [`${actor ? NAME[actor] : 'Nobody'} ${isAllowedTo ? 'does not castle' : actor ? 'cannot castle' : 'can castle'} in these lines.`];
  });
}
