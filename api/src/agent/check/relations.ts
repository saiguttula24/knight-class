import type { Color } from '../../contract';
import { attackers, bestExchange, checkers, isAllowed, nameOf, other, play, reach, squareOf, squaresOf, valueAt, type Board } from '../../chess/board';
import { pinOn } from '../../chess/ideas';
import type { Position, Scene, Step } from '../scene';
import { findObjects, isNegated, isPossibility, type Noun, type Sentence } from './language';
import { describe, findAll, findIdeas, findPieces, isCapturedBy, isMovedBy, isShown, pickSteps, TAKES, withArticle, type Statement } from './statement';
import { findMeant, findSubject, type Subject } from './subject';

// What one piece does to another: it attacks, protects, takes or blocks it. Each of these has to be true in a position of the lines,
// for the piece that is meant and on the square where the text puts it.

/** A verb with those before and after it. "Is attacked by the pawn" is turned around, so the subject always does something. */
interface Relation {
  subject: Subject;
  /** Pieces, and squares without a piece: 'controls e5' */
  targets: (Noun | number)[];
  /** 'protects it': one of these is meant */
  meant: Noun[];
  start: number;
}

const ATTACKS = /\b(?:attack(?:s|ed|ing)?|hits?|hitting|threaten(?:s|ed|ing)?|targets?|targeting)\b/;
const AIMS = /\b(?:looks?|looking|aims?|aiming|points?|pointing) (?:\w+ )?at\b|\beyes\b|\beyeing\b|\bpressures?\b/;
const PROTECTS = /\b(?:defend(?:s|ed|ing)?|protect(?:s|ed|ing)?|guard(?:s|ed|ing)?|cover(?:s|ed|ing)?|support(?:s|ed|ing)?)\b/;
const CONTROLS = /\bcontrol(?:s|led|ling)?\b/;
const BLOCKS = /\bblock(?:s|ed|ing)?\b/;
const SAFE = /\b(?:is|are|was|were|be|stays?|stayed|remains?|sits?|stands?) (?:(?!not\b|never\b|no\b|less\b)\w+ ){0,2}safe(?:ly)?\b(?! (?:to|move|way|choice|plan))|\bto safety\b|\bout of danger\b|\bto a safe (?:square|place)\b/;
const IS_PASSIVE = /\b(?:is|are|was|were|be|been|being|gets?|got|stays?|remains?|keeps? (?:it|them))(?: \w+)? $/;

/** The pieces and squares behind a verb: 'the king and g2' */
function findTargets(statement: Statement, start: number): (Noun | number)[] {
  const targets: (Noun | number)[] = [];
  let end = start;
  for (;;) {
    const objects = findObjects(statement, end), rest = statement.text.slice(end);
    const [whole, square] = /^ (?:both )?(?:the squares? |the pawns? on )?([a-h][1-8])\b/.exec(rest) ?? [];
    if (objects.length > 0) {
      targets.push(...objects);
      end = objects[objects.length - 1]!.end;
    } else if (whole && square) {
      targets.push(squareOf(square));
      end += whole.length;
    } else return targets;
    const [link] = /^(?:,| and| or)(?= )/.exec(statement.text.slice(end)) ?? [];
    if (!link) return targets;
    end += link.length;
  }
}

function findRelations(statement: Statement, verbs: RegExp): Relation[] {
  const { text } = statement;
  return findAll(statement, verbs).filter(({ start }) => !isNegated(statement, start)).flatMap(({ match: [verb], start, end }): Relation[] => {
    const by = /^ (?:\w+ )?by /.exec(text.slice(end))?.[0].length, doer = findSubject(statement, start);
    if (doer.isAsked) return [];
    if (by !== undefined || (/(?:ed|en|ught)$/.test(verb) && IS_PASSIVE.test(text.slice(0, start)))) {
      return [{ subject: { pieces: by === undefined ? [] : findObjects(statement, end + by) }, targets: doer.pieces.length === 1 ? doer.pieces : [], meant: doer.pieces, start }];
    }
    const isPronoun = /^ (?:it|them)\b(?! (?:is|was|has))/.test(text.slice(end));
    return [{ subject: doer, targets: findTargets(statement, end), meant: isPronoun ? findMeant(statement, start, doer) : [], start }];
  });
}

const nameTarget = (target: Noun | number) => (typeof target === 'number' ? nameOf(target) : withArticle(target));

function explain({ pieces: [piece], actor }: Subject, verb: string, target?: Noun | number): string {
  const who = piece ? `T${withArticle(piece).slice(1)} never` : `${actor ? `No ${actor} piece` : 'Nothing'}`;
  return `${who} ${verb} ${target === undefined ? 'it' : nameTarget(target)} in these lines.`;
}

/** 'The queen would attack your king': the line between them opens as soon as one piece moves away. */
const openLines = ({ board, rest }: Position): Position[] => [{ board, rest }, ...board.flatMap((piece, at) => (piece ? [{ board: board.map((other, square) => (square === at ? undefined : other)), rest }] : []))];

/** The positions that a claim without a piece is about: after the move that the text named last. If it named none, or tells what was before, all of them. */
function pickPositions({ scene, text, moves, earlier }: Statement, start: number): Position[] {
  const named = [...earlier.flatMap((sentence: Sentence) => sentence.moves), ...moves.filter(({ end }) => end <= start)].filter(({ steps }) => steps.length > 0).pop();
  if (!named || /\b(?:before|was|were|had)\b/.test(text)) return scene.positions;
  return named.steps.flatMap(({ line, after }) => {
    const index = scene.positions.findIndex(({ board, rest }) => board === after && (rest.length === 0 || rest[0]?.line === line));
    return scene.positions.slice(index, index + 2).filter(({ rest }, offset) => offset === 0 || rest.length < (scene.positions[index]?.rest.length ?? 0));
  });
}

type Test = (board: Board, from: number, target: Noun | number, rest: Step[]) => boolean;

/** Whether the claim is true for one of the pieces that can be meant, or for any piece of a side if none is named */
function isTrue(statement: Statement, { subject: { pieces, actor }, start }: Pick<Relation, 'subject' | 'start'>, targets: (Noun | number)[], test: Test, positions = statement.scene.positions): boolean {
  const possible = pieces.length > 0 ? positions : pickPositions(statement, start).flatMap((position) => (positions === statement.scene.positions ? [position] : openLines(position)));
  return possible.some(({ board, rest }) => {
    const doers = pieces.length > 0 ? pieces.flatMap((piece) => findPieces(board, piece)) : (['white', 'black'] as const).filter((color) => isShown(actor, color)).flatMap((color) => squaresOf(board, color));
    return doers.some((from) => targets.every((target) => test(board, from, target, rest)));
  });
}

const findTarget = (board: Board, target: Noun | number): number[] => (typeof target === 'number' ? [target] : findPieces(board, target));

const attacks: Test = (board, from, target) => findTarget(board, target).some((at) => reach(board, from).includes(at) && (typeof target === 'number' || board[at]?.color !== board[from]?.color));
const reaches: Test = (board, from, target) => findTarget(board, target).some((at) => reach(board, from).includes(at));

/** Whether a piece is taken in the moves that follow, and nobody takes back */
function isLost(rest: Step[], square: number, color: Color): boolean {
  let at = square;
  for (const [index, step] of rest.entries()) {
    if (step.from === at) at = step.to;
    else if (step.to === at && step.captured && step.color !== color) return rest[index + 1]?.to !== at;
  }
  return false;
}

/** A piece protects another one if it could take back there. A king cannot be protected, but a piece can stand between it and an attacker. */
const protects: Test = (board, from, target, rest) => {
  const color = board[from]?.color ?? 'white';
  if (typeof target === 'number') return reach(board, from).includes(target);
  return findPieces(board, target).some((at) => {
    if (board[at]?.color !== color || at === from) return false;
    if (board[at]?.kind === 'k') return pinOn(board, from)?.behind === at;
    const enemies = attackers(board, at, other(color));
    const canTakeBack = enemies.length === 0 ? reach(board, from).includes(at) : enemies.some((enemy) => {
      const taken = play(board, enemy, at);
      return reach(taken, from).includes(at) && isAllowed(taken, from, at);
    });
    return canTakeBack && !isLost(rest, at, color);
  });
};

const blocks: Test = (board, from, target) => findTarget(board, target).some((at) => {
  const piece = board[at];
  if (piece?.kind === 'p') return from === at + (piece.color === 'white' ? 8 : -8);
  return 'brq'.includes(piece?.kind ?? '-') && reach(board, at).includes(from);
});

/** One reason for the first target that does not fit. If all of them fit alone, but never together, that is wrong as well. */
function checkRelation(statement: Statement, verbs: RegExp, verb: string, test: Test, isTogether = false, positions?: Position[]): string[] {
  return findRelations(statement, verbs).flatMap((relation) => {
    const { subject, targets, meant } = relation, holds = (those: (Noun | number)[]) => isTrue(statement, relation, those, test, positions);
    if (meant.length > 0) return meant.some((noun) => holds([noun])) ? [] : [explain(subject, verb, meant[0])];
    const wrong = targets.find((target) => !holds([target]));
    if (wrong !== undefined) return [explain(subject, verb, wrong)];
    return isTogether && targets.length > 1 && !holds(targets) ? [`No piece ${verb} ${targets.map(nameTarget).join(' and ')} at the same time.`] : [];
  });
}

export function checkAttacks(statement: Statement): string[] {
  const { scene, text } = statement, isImagined = /\b(?:would|if|when|once|as soon as)\b/.test(text), open = () => scene.positions.flatMap(openLines);
  return [
    ...checkRelation(statement, ATTACKS, 'attacks', attacks, true, isImagined && ATTACKS.test(text) ? open() : undefined),
    // Somebody can look at a square as well, so this is only about pieces.
    ...(findAll(statement, AIMS).some(({ start }) => findSubject(statement, start).pieces.length > 0) ? checkRelation(statement, AIMS, 'looks at', reaches, false, open()) : []),
    ...checkRelation(statement, CONTROLS, 'controls', reaches),
  ];
}

export function checkProtection(statement: Statement): string[] {
  return [...checkRelation(statement, PROTECTS, 'protects', protects), ...checkRelation(statement, BLOCKS, 'blocks', blocks), ...checkBlockedCheck(statement), ...checkSafety(statement), ...checkUnprotected(statement)];
}

/** 'The bishop blocks the check' */
function checkBlockedCheck(statement: Statement): string[] {
  return findAll(statement, /\bblocks? (?:the|this|a) check\b/).filter(({ start }) => !isNegated(statement, start)).flatMap(({ start }) => {
    const { pieces } = findSubject(statement, start);
    const isBlocked = statement.scene.steps.some((step) => checkers(step.before, step.color).length > 0 && step.piece.kind !== 'k' && !step.captured && (pieces.length === 0 || pieces.some((piece) => isMovedBy(step, piece))));
    return isBlocked ? [] : ['Nothing blocks a check in these lines.'];
  });
}

/** 'It stays safe': nobody takes this piece in the line, and nobody could win it there. A king is safe if no check follows. */
function checkSafety(statement: Statement): string[] {
  const { scene } = statement;
  return findAll(statement, SAFE).filter(({ start }) => !isNegated(statement, start)).flatMap(({ start }) => {
    const { pieces, isAsked } = findSubject(statement, start), [piece] = pieces;
    if (isAsked || !piece) return [];
    const isSafe = scene.positions.some(({ board, rest }) => pieces.some((noun) => findPieces(board, noun).some((at) => {
      const { kind, color } = board[at]!;
      if (kind === 'k') return checkers(board, color).length === 0 && !rest.some((step) => step.color !== color && /[+#]$/.test(step.move.san));
      return bestExchange(board, at, other(color)) <= 0 && !isTaken(rest, at, color);
    })));
    return isSafe ? [] : [`T${withArticle(piece).slice(1)} is not safe in these lines.`];
  });
}

/** Whether a piece is taken in the moves that follow, also if somebody takes back */
function isTaken(rest: Step[], square: number, color: Color): boolean {
  let at = square;
  for (const step of rest) {
    if (step.from === at) at = step.to;
    else if (step.to === at && step.color !== color) return true;
  }
  return false;
}

const UNPROTECTED = /\b(?:undefended|unprotected|unguarded|loose|(?:not|n't|no longer|never) (?:\w+ )?(?:protected|defended|guarded)|without (?:any )?(?:protection|defen[cs]e|a defender)|no (?:protection|defenders?|defen[cs]e)|for free|(?:nothing|nobody|no piece|no one) (?:protects|defends|guards|covers)|free (?:pawn|knight|bishop|rook|queen|piece))\b/;

function checkUnprotected(statement: Statement): string[] {
  const { nouns, scene } = statement;
  return findAll(statement, UNPROTECTED).flatMap(({ start, end }) => {
    const isLoose = (noun: Noun) => scene.positions.some(({ board }) => findPieces(board, noun).some((at) => {
      const color = board[at]?.color ?? 'white';
      // A pinned piece protects nothing, so it also counts whether the enemy can take without paying.
      return attackers(board, at, color).length === 0 || bestExchange(board, at, other(color)) >= valueAt(board, at);
    }));
    // 'The knight leaves e7 unprotected' and 'nobody guards e7' are about a square
    if (/^ [a-h][1-8]\b/.test(statement.text.slice(end)) || /\b[a-h][1-8](?: \w+){0,2} $/.test(statement.text.slice(Math.max(...nouns.filter((noun) => noun.start <= start).map((noun) => noun.end), 0), start))) return [];
    const inside = nouns.find((noun) => noun.start <= start && noun.end >= end), before = nouns.filter((noun) => noun.end <= start), { pieces } = findSubject(statement, start), [direct] = pieces;
    // "The pawn is attacked by the queen and not protected" is about the pawn
    const isHelper = direct && /\bby (?:[^,]* and )?$/.test(statement.text.slice(0, direct.start));
    const meant = inside ? [inside] : direct && !isHelper ? pieces : before.length > 0 ? before : nouns.slice(0, 1), [around] = meant;
    if (around ? meant.some(isLoose) : findIdeas(scene, ['hanging-piece', 'mate']).length > 0) return [];
    return [around ? `T${withArticle(around).slice(1)} is protected in these lines.` : 'The code found no unprotected piece here.'];
  });
}

/** Whether a side could win this piece at some point: 'Black wants to win your bishop' */
export const isAttacked = ({ positions }: Scene, piece: Noun): boolean =>
  positions.some(({ board }) => findPieces(board, piece).some((at) => attackers(board, at, other(board[at]?.color ?? 'white')).length > 0));

/** 'The knight goes to a6, and the bishop takes it on f6': the piece that "it" means has to stand there at some point. */
export function checkMeantPlaces(statement: Statement): string[] {
  const { text, scene } = statement;
  return [TAKES, ATTACKS, PROTECTS].flatMap((verbs) => findAll(statement, verbs)).flatMap(({ start, end }) => {
    const place = /^ (?:it|them) (?:on|at) ([a-h][1-8])\b/.exec(text.slice(end))?.[1], square = place ? squareOf(place) : -1;
    const meant = place ? findMeant(statement, start, findSubject(statement, start)) : [], [noun] = meant;
    const canBeThere = ({ kind, square: known }: Noun) => known === undefined || known === square || scene.steps.some((step) => step.piece.kind === kind && step.from === known && step.to === square);
    return noun && !meant.some(canBeThere) ? [`T${withArticle(noun).slice(1)} is never on ${place} in these lines.`] : [];
  });
}

export function checkCaptures(statement: Statement): string[] {
  return findRelations(statement, TAKES).flatMap((relation) => {
    const { subject, targets, meant, start } = relation, { pieces, actor } = subject, objects = (meant.length > 0 ? meant : targets).filter((target) => typeof target !== 'number');
    if (objects.length === 0) return [];
    const isTakenInLine = objects.some((object) => pickSteps(statement).some((step) => isCapturedBy(step, object)
      && (pieces.length === 0 ? isShown(actor, step.color) : pieces.some((piece) => isMovedBy(step, piece)))));
    const isTrueLater = isPossibility(statement, start) && isTrue(statement, relation, objects.slice(0, 1), attacks);
    return isTakenInLine || isTrueLater ? [] : [explain(subject, 'takes', objects[0])];
  });
}

/** 'Black takes back with the bishop' */
export function checkTools(statement: Statement): string[] {
  const { nouns, text } = statement;
  return findAll(statement, TAKES).filter(({ start }) => !isNegated(statement, start)).flatMap(({ end }) => {
    const objects = findObjects(statement, end), after = objects[objects.length - 1]?.end ?? end;
    const [phrase] = /^(?: back| it)? with (?=(?:the|your|an?|its|his) )/.exec(text.slice(after)) ?? [], tool = phrase && nouns.find(({ start }) => start === after + phrase.length);
    if (!tool || pickSteps(statement).some((step) => step.captured && isMovedBy(step, tool) && (objects.length === 0 || objects.some((object) => isCapturedBy(step, object))))) return [];
    return [`The ${describe(tool)} never takes ${objects[0] ? withArticle(objects[0]) : 'anything'} in these lines.`];
  });
}
