import type { Color, Line } from '../../contract';
import { boardOf, other, squaresOf, valueAt, VALUE, type Board, type Kind } from '../../chess/board';
import { NAME, PIECE } from '../../chess/words';
import type { Step } from '../scene';
import { isAttacked } from './relations';
import { findActor, findObjects, isNegated, isPossibility, type Noun, type WrittenMove } from './language';
import { findAll, isCapturedBy, isShown, NUMBERS, pickLines, pickSteps, withArticle, type Statement } from './statement';
import { findSubject } from './subject';

const CONTRAST = /\b(?:but|however|though|although|at first|only|then|until|looks?|seems?|for(?! free| nothing)|back|and)\b/;
const WINS = /\b(?:wins?|winning|won|gains?|gaining|gained|picks? up|nets?|collects?)(?: back)?\b/;
const LOSES = /\b(?:los(?:es?|ing|t)|blunder(?:s|ed)|drops|dropped|gives? (?:up|away)|gave (?:up|away)|giving (?:up|away)|sacrific(?:es?|ed|ing)|costs?|costing)\b/;

/** What the code says about a line: 'White wins a knight and two pawns for a bishop.' */
function readMaterial({ material = '' }: Line): { winner: Color; won: string; paid: string } | undefined {
  const [, winner, won = '', paid = ''] = /^(White|Black) (.+?)(?: for (.+))?\.$/.exec(material) ?? [];
  return winner ? { winner: winner === 'White' ? 'white' : 'black', won, paid } : undefined;
}

function countIn(words: string, { kind }: Noun): number {
  const names = kind ? [PIECE[kind]] : [PIECE.n, PIECE.b, PIECE.r, PIECE.q];
  return Math.max(...names.map((name) => {
    const [, amount = '', plural] = new RegExp(`(\\w+) ${name}(s?)`).exec(words) ?? [];
    return !amount ? 0 : plural ? NUMBERS[amount] ?? 2 : 1;
  }));
}

/** Whether a side gets this piece in a line. A pawn that costs the queen later is only won for a moment, and the sentence has to say so. */
function isWon(statement: Statement, piece: Noun, winner: Color | undefined, isPossible: boolean): boolean {
  const isInResult = pickLines(statement).map(readMaterial).some((result) => result && isShown(winner, result.winner) && countIn(result.won, piece) >= piece.count);
  if (isInResult) return true;
  return pickSteps(statement).some((step) => isCapturedBy(step, { ...piece, color: undefined }) && isShown(winner, step.color)
    && (isPossible || CONTRAST.test(statement.text) || 'mate' in step.line.score));
}

/** 'a queen for a knight': what the other side gets for it */
function checkPrice(statement: Statement, piece: Noun, end: number): string[] {
  const [phrase, isFree] = /^ for (?:just |only )?(free|nothing)?/.exec(statement.text.slice(end)) ?? [], results = pickLines(statement).flatMap((line) => readMaterial(line) ?? []);
  if (!phrase || results.length === 0) return [];
  const price = findObjects(statement, end + phrase.length);
  if (isFree && results.every(({ paid }) => paid)) return [`This is not for free: ${pickLines(statement).find(({ material }) => material)?.material}`];
  // Both sides can be named first: 'White wins a queen for a knight', 'White loses a knight for a queen'
  const isInResult = results.some(({ won, paid }) => price.every((other) => countIn(paid, other) > 0 || countIn(won, other) > 0));
  // 'White gives up a knight for a pawn': nobody wins anything in the end, but both are taken in the same line
  const isInLine = pickSteps(statement).some((given) => isCapturedBy(given, { ...piece, color: undefined })
    && price.every((other) => pickSteps(statement).some((step) => step.line === given.line && step.color !== given.color && isCapturedBy(step, { ...other, color: undefined }))));
  return isInResult || isInLine ? [] : [`The price is different: ${pickLines(statement).find(({ material }) => material)?.material}`];
}

export function checkMaterial(statement: Statement): string[] {
  const { text, scene, side } = statement;
  const check = (verbs: RegExp, isGain: boolean) => findAll(statement, verbs).filter(({ start }) => !isNegated(statement, start)).flatMap(({ start, end, match: [verb] }) => {
    // 'costs you the queen'
    const [toWhom = '', word] = /^ (you|white|black|your opponent)(?= )/.exec(text.slice(end)) ?? [];
    const subject = findSubject(statement, start).pieces[0]?.color;
    const actor = word ? (word === 'you' ? side : word === 'white' || word === 'black' ? word : other(side)) : verb.startsWith('cost') ? undefined : findActor(statement, start)?.color ?? subject;
    const winner = actor && (isGain ? actor : other(actor)), isPossible = isPossibility(statement, start) || /^(?:sacrific|give|gave|giving)/.test(verb);
    const name = winner ? NAME[winner] : 'Nobody';
    if (/^ (?:some |more |a lot of )?material\b/.test(text.slice(end + toWhom.length))) {
      return scene.lines.map(readMaterial).some((result) => result && isShown(winner, result.winner)) ? [] : [`${winner ? `${name} does not win` : 'Nobody wins'} material in these lines.`];
    }
    if (/^ the exchange\b/.test(text.slice(end + toWhom.length))) {
      return scene.lines.map(readMaterial).some((result) => result?.won.includes('rook') && /bishop|knight/.test(result.paid) && isShown(winner, result.winner)) ? [] : ['Nobody wins a rook for a smaller piece in these lines.'];
    }
    const pieces = findObjects(statement, end + toWhom.length);
    // 'Black wants to win your bishop': an attack on it is enough
    const isWanted = (piece: Noun) => isGain && isPossibility(statement, start) && isAttacked(scene, { ...piece, ...(winner && { color: other(winner) }) });
    const wrong = pieces.filter((piece) => !isWon(statement, piece, winner, isPossible) && !isWanted(piece)).map((piece) => `${winner ? `${name} does not win` : 'Nobody wins'} ${piece.kind ? `a ${PIECE[piece.kind]}` : 'a piece'} in these lines.`);
    return wrong.length > 0 || pieces.length === 0 ? wrong : checkPrice(statement, pieces[pieces.length - 1]!, pieces[pieces.length - 1]!.end);
  });
  const lost = findAll(statement, /\b(?:is|are|was|will be|falls|goes) (?:simply |just |now |then )?(?:lost|gone|won)\b|\bfalls\b/).flatMap(({ start }) => {
    const { pieces, isClear } = findSubject(statement, start), [piece] = pieces;
    return !piece || !isClear || isNegated(statement, start) || scene.steps.some((step) => pieces.some((noun) => isCapturedBy(step, { ...noun, square: undefined }))) ? [] : [`Nobody takes ${withArticle(piece)} in these lines.`];
  });
  return [...check(WINS, true), ...check(LOSES, false), ...lost];
}

const TRADES = /\b(?:trad(?:es?|ed|ing)|exchang(?:es?|ed|ing)|swap(?:s|ped|ping)?)(?: off)?(?: of)? (?:the |both |your )?(?=(pawn|knight|bishop|rook|queen)s\b)/;

/** 'You trade the queens': both sides take one in the same line */
export function checkTrades(statement: Statement): string[] {
  return findAll(statement, TRADES).filter(({ start, end }) => !isNegated(statement, start) && !/\b(?:offer|avoid|like)/.test(statement.text.slice(0, start)) && !/^[^,]*\b(?:look|seem)/.test(statement.text.slice(end))).flatMap(({ match: [, name = ''] }) => {
    const isTraded = statement.scene.lines.some((line) => (['white', 'black'] as const).every((color) => statement.scene.steps.some((step) => step.line === line && step.color === color && step.captured && PIECE[step.captured] === name)));
    return isTraded ? [] : [`Nobody trades ${name}s in these lines.`];
  });
}

const pointsOf = (board: Board, color: Color) => squaresOf(board, color).reduce((sum, at) => sum + valueAt(board, at), 0);
const AHEAD = /\b(an?|one|two|three|the) (?:whole |full |clear |extra )?(pawn|knight|bishop|rook|queen|piece)s? (ahead|up|down|behind|more|less)\b|\b(an|one|two|three) extra (pawn|knight|bishop|rook|queen|piece)s?\b/;

export function checkBalance(statement: Statement): string[] {
  const { scene, text } = statement;
  // In the middle of an exchange, everybody is a rook ahead for a moment.
  const boards = [...scene.moments.map(({ facts }) => boardOf(facts.move.before)), ...scene.lines.flatMap(({ moves }) => moves.slice(-1).map(({ after }) => boardOf(after)))];
  const claims = findAll(statement, AHEAD).filter(({ start }) => !isNegated(statement, start)).filter(({ match, start }) => {
    const [, amount = match[4] ?? '', name = '', word = 'more', , extra] = match, actor = findActor(statement, start)?.color;
    const kind = (Object.keys(PIECE) as Kind[]).find((key) => PIECE[key] === (extra ?? name)), wanted = (kind ? VALUE[kind] : VALUE.n) * (NUMBERS[amount] ?? 1);
    const sides = (['white', 'black'] as const).filter((color) => isShown(actor, /down|behind|less/.test(word) ? other(color) : color));
    const isExtra = (board: Board, color: Color) => squaresOf(board, color, kind).length - squaresOf(board, other(color), kind).length >= (NUMBERS[amount] ?? 1);
    return !boards.some((board) => sides.some((color) => (extra && kind ? isExtra(board, color) : pointsOf(board, color) - pointsOf(board, other(color)) >= Math.max(wanted - 1, 1))));
  }).map(() => 'The number of pieces on the board says something else.');
  const isEqual = /\bmaterial is (?:\w+ )?(?:even|equal|level)\b|\bsame (?:amount of )?material\b/.test(text);
  return isEqual && !boards.some((board) => pointsOf(board, 'white') === pointsOf(board, 'black')) ? [...claims, 'One side has more material all the time.'] : claims;
}

/** Words for who stands better, and the chance to win that they need */
const JUDGMENTS: [words: RegExp, isTrue: (chance: number) => boolean][] = [
  [/\bwinning(?= (?:position|game|advantage|attack)\b)|\b(?:is|are|was|were|stays?|still) (?:\w+ )?winning\b(?! (?:an?|the|back|two|three|material|your|move)\b)|\bwins? the game\b|\bdecisive (?:advantage|attack)\b/, (chance) => chance >= 68],
  [/\b(?:is|are|was|were|stands?|stood|stays?) (?:\w+ )?(?:better|on top)\b|\b(?:has|have|had|keeps?|gets?) (?:an?|the) (?:\w+ )?(?:advantage|edge|upper hand)\b/, (chance) => chance >= 53],
  [/\b(?:is|are|was|were) (?:\w+ )?(?:losing|lost)\b(?! (?:an?|the|two|material|your)\b)|\blos(?:es?|ing) the game\b/, (chance) => chance <= 35],
  [/\b(?:is|are|was|were) (?:\w+ )?(?:worse|in (?:\w+ )?trouble)\b/, (chance) => chance <= 47],
];
const EQUAL = /\b(?:is|are|was|were|stays?|remains?|about|roughly|an?) (?:\w+ )?(?:equal|balanced|level)\b(?! (?:to|in value))|\b(?:game|position|chances) (?:is|are|was|were|stays?) (?:\w+ )?even\b/;

/** The chances of the side whose lesson it is, at the time that the sentence talks about */
function pickChances(statement: Statement): number[] {
  const { scene, text } = statement;
  const before = scene.moments.flatMap(({ facts }) => [facts.chanceBefore, facts.better.chance]);
  const after = scene.moments.flatMap(({ facts }) => [facts.chanceAfter, facts.played.chance]), tried = scene.moments.flatMap((moment) => moment.tried.map(({ chance }) => chance));
  if (/\b(?:before|was|were|had)\b/.test(text) && !/\b(?:after|now|is|are|has|have)\b/.test(text)) return before;
  const named = pickLines(statement);
  if (named.length < scene.lines.length && !/\b(?:before|was|were|had)\b/.test(text)) return named.map(({ chance }) => chance);
  return /\bnow\b|\bafter this\b/.test(text) && !/\b(?:before|if|would|could|better|instead)\b/.test(text) ? after : [...before, ...after, ...tried];
}

export function checkChances(statement: Statement): string[] {
  const { side, text } = statement, chances = pickChances(statement);
  const wrong = JUDGMENTS.flatMap(([words, isTrue]) => findAll(statement, words).flatMap(({ start, end }) => {
    if (isNegated(statement, start)) return [];
    const [, forWhom] = /^[^,;]*? for (white|black|you)\b/.exec(text.slice(end)) ?? [], subject = findActor(statement, start + 1);
    // 'The queen is lost' and 'Nf6 is better' are not about the game
    const isDirect = subject && !statement.nouns.some((noun) => noun.start >= subject.end && noun.end <= start);
    const color = forWhom ? (forWhom === 'you' ? side : forWhom as Color) : isDirect ? subject.color : undefined;
    return !color || chances.some((chance) => isTrue(color === side ? chance : 100 - chance)) ? [] : [`The engine does not see it this way for ${NAME[color]}.`];
  }));
  const isWrongEqual = EQUAL.test(text) && !/material/.test(text) && !chances.some((chance) => chance >= 33 && chance <= 67);
  return isWrongEqual ? [...wrong, 'The engine does not call this equal.'] : wrong;
}

const PRAISE_BEFORE = /\b(?:best|better|right|correct|strongest|stronger|good|safer?) (?:\w+ ){0,2}(?:is|was|would be|would have been|were)[ :]*$|\b(?:better|correct|best) (?:is|was)[ :]*$|\bshould (?:have )?(?:play(?:ed)?|choose|chosen)[ :]*$/;
const PRAISE_AFTER = /^ (?:is|was|would be|would have been) (?:the |an? )?(?:\w+ )?(?:best|better|good|strong|stronger|right|correct|safe|fine|excellent|great)\b/;
const BLAME_AFTER = /^ (?:(?:is|was|would be) (?:the |an? )?(?:\w+ )?(?:mistakes?|blunder|bad|wrong|error|weak|losing|inaccura\w+)\b|loses\b|fails\b|(?:does not|doesn't) work\b)/;
/** In points of the chance to win. The website counts a move of the pupil as right up to 5. */
const SMALL_LOSS = 10;

/** 'Better is Nf6' has to be true, and nobody may call the best move a mistake. */
export function checkVerdicts({ moves, text, scene }: Statement): string[] {
  const getLoss = ({ line }: Step) => (scene.moments.find(({ facts, tried }) => [facts.played, facts.better, ...tried].includes(line))?.facts.better.chance ?? 0) - line.chance;
  return moves.flatMap(({ steps, start, end }: WrittenMove) => {
    const losses = steps.filter(({ isFirst }) => isFirst).map(getLoss), san = steps[0]?.move.san;
    if (losses.length === 0) return [];
    const isPraised = PRAISE_BEFORE.test(text.slice(0, start)) || PRAISE_AFTER.test(text.slice(end)), isBlamed = BLAME_AFTER.test(text.slice(end));
    if (isPraised && Math.min(...losses) > SMALL_LOSS) return [`The engine does not think that ${san} is good.`];
    return isBlamed && Math.max(...losses) < SMALL_LOSS / 2 ? [`The engine thinks that ${san} is good.`] : [];
  });
}
