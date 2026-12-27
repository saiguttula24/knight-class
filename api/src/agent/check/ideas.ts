import type { Idea } from '../../contract';
import { checkers, other } from '../../chess/board';
import { pinOn } from '../../chess/ideas';
import { NAME, PIECE } from '../../chess/words';
import type { Step } from '../scene';
import { findActor, findObjects, isNegated, type Noun } from './language';
import { findAll, findIdeas, findPieces, isMovedBy, isShown, NUMBERS, withArticle, type Field, type Statement } from './statement';
import { findMeant, findSubject } from './subject';

/** The words for an idea, and what the code must have found before a text may use them */
const IDEAS: [name: string, words: RegExp, ideas: Idea[]][] = [
  ['fork', /\bfork(?:s|ed|ing)?\b|\bdouble attack\b/, ['fork']],
  ['attack on two pieces', /\b(?:two|both|three) (?:\w+ )?(?:pieces|things|targets) (?:at once|at the same time)\b|\battacks? (?:two|both|three) (?:pieces|things|targets)\b/, ['fork', 'discovered-attack', 'double-check', 'skewer']],
  ['pin', /\bpin(?:s|ned|ning)?\b/, ['pin']],
  ['skewer', /\bskewer(?:s|ed|ing)?\b/, ['skewer']],
  ['discovered attack', /\bdiscovered (?:attack|check)\b|\bdiscovers? (?:an? )?(?:attack|check)\b/, ['discovered-attack', 'double-check']],
  ['double check', /\b(?:a|with|gives?|is) double[- ]check\b/, ['double-check']],
  ['mate on the back row', /\bback[- ](?:rank|row) (?:check)?mate\b|\b(?:check)?mate on (?:the|its|your) back (?:rank|row)\b|\bweak back (?:rank|row)\b/, ['back-rank']],
  ['new queen', /\bpromot(?:es?|ed|ing|ion)\b|\bbecomes? a (?:new )?(?:queen|rook|knight|bishop)\b|\bnew queen\b/, ['promotion']],
  ['lost defender', /\b(?:removes?|removing|takes? away|taking away|eliminates?) (?:the|its|a|your|his|white's|black's) (?:only )?(?:defender|protection|guard)\b/, ['removes-defender']],
];
const TRAPPED = /\btrap(?:s|ped|ping)\b|\bcan (?:be )?trap\b|\b(?:no|without a|not a single|one) (?:way out|escape|safe squares?|way back|squares? left)\b|\bnowhere (?:\w+ )?to (?:go|run|hide)\b|\b(?:cannot|can't|can not|can no longer) (?:escape|get out|run away)\b/;

/** The pieces that a sentence connects with an idea: 'the knight forks the king and the queen' */
const findNamed = (statement: Statement, start: number, end: number): Noun[] => {
  const by = /^ by /.test(statement.text.slice(end)) ? ' by'.length : 0;
  return [...findSubject(statement, start).pieces.slice(0, 1), ...findObjects(statement, end + by)];
};

/** 'The knight is pinned to the king by the bishop', or 'the bishop pins the knight' */
function isPinned(statement: Statement, start: number, end: number): boolean {
  const { scene, text, nouns } = statement, isActive = /pins$|pinning$/.test(text.slice(start, end));
  // 'The pinned knight', 'the bishop pins the knight', or 'the knight is pinned'
  const { pieces } = findSubject(statement, start), inside = nouns.find((noun) => noun.start <= start && noun.end >= end);
  const candidates = inside ? [inside] : !isActive ? pieces : /^ (?:it|them)\b/.test(text.slice(end)) ? findMeant(statement, start, { pieces }) : findObjects(statement, end), rest = text.slice(end);
  const findAfter = (word: string) => nouns.find((noun) => noun.start === end + rest.indexOf(` ${word} `) + word.length + 2 && rest.includes(` ${word} `));
  const [behind, pinner] = [findAfter('to'), isActive ? pieces[0] : findAfter('by')];
  if (candidates.length === 0) return findIdeas(scene, ['pin']).length > 0;
  return scene.positions.some(({ board }) => candidates.flatMap((pinned) => findPieces(board, pinned)).some((at) => {
    const pin = pinOn(board, at);
    return pin && (!behind || findPieces(board, behind).includes(pin.behind)) && (!pinner || findPieces(board, pinner).includes(pin.pinner));
  }));
}

export function checkIdeas(statement: Statement): string[] {
  const { scene, nouns } = statement;
  const unproven = IDEAS.filter(([name, words, ideas]) => {
    const [found] = findAll(statement, words);
    if (!found) return false;
    if (name === 'pin') return !isPinned(statement, found.start, found.end);
    if (name === 'new queen' && scene.steps.some(({ promotion }) => promotion)) return false;
    const pieces = name === 'fork' ? findNamed(statement, found.start, found.end).flatMap(({ kind }) => (kind ? [PIECE[kind]] : [])) : [];
    return !findIdeas(scene, ideas).some((text) => pieces.every((piece) => text.includes(piece)));
  }).map(([name]) => `The code found no such ${name} in these lines.`);

  const [trap] = findAll(statement, TRAPPED);
  if (!trap) return unproven;
  const [piece] = [...findObjects(statement, trap.end), ...nouns.filter(({ end }) => end <= trap.start).slice(-1)], isKing = piece?.kind === 'k';
  const texts = findIdeas(scene, isKing ? ['mate', 'back-rank'] : ['trapped-piece']);
  const isTrapped = texts.some((text) => isKing || !piece?.kind || text.includes(PIECE[piece.kind])) || (!piece && findIdeas(scene, ['mate']).length > 0);
  return isTrapped ? unproven : [...unproven, `The code found no trapped ${piece?.kind ? PIECE[piece.kind] : 'piece'} in these lines.`];
}

const CHECK = /\b(?:gives?|giving|gave|with|in|into|out of|from|is|another|a|the|discovered|double|by|after) check\b(?! (?:if|whether|what|for|that|every|each|all|your|the|where|which|how|twice))|\bchecks? (?:on|from|along) \b|\bchecks? (?:the|your|white's|black's) (?:\w+ )?king\b(?!'s| (?:safety|position))|\bchecks? (?:you|them|white|black)\b/;
/** 'Check your king first' is advice */
const ADVICE = /^check /;

/** 'Is there a check?' is a good hint. Everything else is about a check that must be in a line. */
export function checkChecks(statement: Statement, field: Field): string[] {
  if (field === 'hint') return [];
  const { scene, nouns } = statement, checks = scene.steps.filter(({ move }) => /[+#]$/.test(move.san));
  const claims = findAll(statement, CHECK).filter(({ match: [words], start }) => !isNegated(statement, start) && !(start === 0 && ADVICE.test(words)));
  return claims.flatMap(({ match: [words], start, end }) => {
    const [tool] = /^ with /.test(statement.text.slice(end)) ? findObjects(statement, end + ' with '.length) : [];
    const isReceived = /^(?:in|into|out of|from) /.test(words), { pieces } = findSubject(statement, start);
    const actor = /^(?:the|a|another|is|by|after) /.test(words) ? undefined : findActor(statement, start)?.color ?? (isReceived ? pieces[0]?.color : undefined);
    // 'The bishop takes the pawn with check': any piece before it can be the one. 'White takes the pawn with check': any white piece
    const givers = tool ? [tool] : /^with /.test(words) ? (actor ? [] : nouns.filter(({ end }) => end <= start)) : /^(?:giv|gave|check)/.test(words) ? pieces : [];
    const isTrue = checks.some((step) => (isReceived ? isShown(actor, other(step.color)) : givers.length > 0 ? givers.some((giver) => givesCheck(step, giver)) : isShown(actor, step.color)));
    return isTrue ? [] : ['There is no such check in these lines.'];
  });
}

const KING_HAS_TO_MOVE = /\b(?:forc(?:es?|ing)|makes?|making) \w+(?: \w+)? (?:to )?move (?:your|their|the|its) king\b|\bking (?:has|needs|is forced) to move\b|\bking must move\b|\b(?:must|has to|have to|needs? to) move (?:your|their|the|its) king\b/;

/** 'You have to move your king': only a check can force that. */
export function checkForcedKing(statement: Statement, field: Field): string[] {
  if (field === 'hint') return [];
  return findAll(statement, KING_HAS_TO_MOVE).filter(({ start }) => !isNegated(statement, start)).flatMap(({ start, end }) => {
    const king = statement.nouns.find((noun) => noun.kind === 'k' && noun.start < end && noun.end > start);
    const isForced = statement.scene.steps.some(({ piece, color, before }) => piece.kind === 'k' && checkers(before, color).length > 0 && isShown(king?.color, color));
    return isForced ? [] : ['No check forces this king to move in these lines.'];
  });
}

/** Either the piece that moves gives check, or the one behind it */
const givesCheck = (step: Step, piece: Noun) => isMovedBy(step, piece) || checkers(step.after, other(step.color)).some((at) => findPieces(step.after, piece).includes(at));

const MATE = /\b(?:check)?mat(?:e|es|ed|ing)\b/;
const MATES = /\b(?:check)?mates\b|\b(?:can|could|will|would|to) (?:check)?mate\b|\b(?:gives?|forces?|has|delivers?) (?:a )?(?:check)?mate\b/;

export function checkMate(statement: Statement): string[] {
  const [found] = findAll(statement, MATE);
  if (!found) return [];
  const mates = statement.scene.lines.flatMap(({ score }) => ('mate' in score ? [score.mate] : []));
  if (mates.length === 0) return ['The engine found no checkmate here.'];

  const [active] = findAll(statement, MATES), actor = active && findActor(statement, active.start)?.color;
  if (actor && !isNegated(statement, active.start) && !mates.some((mate) => (mate > 0 ? 'white' : 'black') === actor)) return [`${NAME[other(actor)]} is the side that can give checkmate here, not ${NAME[actor]}.`];

  const [tool] = /^ with /.test(statement.text.slice(found.end)) ? findObjects(statement, found.end + ' with '.length) : [];
  const subject = active && findSubject(statement, active.start), giver = tool ?? (subject?.isClear ? subject.pieces[0] : undefined), last = statement.scene.steps.filter(({ move }) => move.san.endsWith('#'));
  if (giver && last.length > 0 && !last.some((step) => givesCheck(step, giver))) return [`T${withArticle(giver).slice(1)} does not give the checkmate.`];

  const [, count = ''] = /\bmates? in (\w+)/.exec(statement.text) ?? [], wanted = NUMBERS[count] ?? Number(count);
  return wanted && !mates.some((mate) => Math.abs(mate) >= wanted) ? ['The checkmate takes a different number of moves.'] : [];
}
