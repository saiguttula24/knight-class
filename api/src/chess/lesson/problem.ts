import type { Color, MomentFacts } from '../../contract';
import { attackers, squaresOf, valueAt, VALUE } from '../board';
import { whyInDanger } from '../danger';
import { pinOn } from '../ideas';
import { compare } from '../material';
import { purposes } from '../purpose';
import { NAME, PIECE, capital, pieceOn, pieces, times } from '../words';
import { from, join, lastOf, mateStory, mover, standing, to, victim, victimOn, wasStanding, type Sentences } from './phrases';
import { whyNotTakeBack } from './take-back';
import type { Told, Topic, View } from './topic';

/** Why the move of the game was a mistake */
export function problemOf(topic: Topic, view: View): Sentences {
  const { facts: { move: { san }, chanceBefore, chanceAfter }, me, enemy: color, better, board, move, answer } = view;
  const enemy = NAME[color];
  const reply = answer?.move.san ?? '';
  const noTakingBack = answer && whyNotTakeBack(answer, view.played.study.steps.slice(2), me);
  const loss = join([noTakingBack, laterTrick(view), lossWords(view)]);
  const takes = `${enemy} takes it with ${reply}.`;
  switch (topic) {
    case 'stalemate':
      return [`After ${san} ${enemy} has no legal move and is not in check. That is stalemate, and the game is a draw.`, chanceBefore >= 70 && 'You were winning before it.'];
    case 'ignored-mate':
      return [`${enemy} was threatening ${reply}, and ${san} does not stop it.`, mateDetail(view)];
    case 'back-rank':
    case 'allowed-mate':
      return [...mateLine(view), mateDetail(view)];
    case 'ignored-danger':
      return [answer && `Your ${pieceOn(board, answer.to)} ${whyInDanger(board, answer.to, me)}.`, `${san} does not help it, and ${takes}`, loss];
    case 'unsafe-square':
      return [move && `On ${to(move)} your ${mover(move)} ${whyInDanger(move.after, move.to, me)}. ${takes}`, loss];
    case 'bad-trade':
      return [`You take the ${victimOn(move)}, but ${enemy} takes back with ${reply}.`, brokenPin(view), loss];
    case 'left-post':
      return [`Your ${mover(move)} on ${from(move)} protected the ${victimOn(answer)}. After ${san} it does not do that any more, and ${takes}`, loss];
    case 'opened-line':
      return [`Your ${mover(move)} leaves ${from(move)} and opens the line from ${enemy}'s ${mover(answer)} to your ${victimOn(answer)}. ${takes}`, loss];
    case 'doubtful-gain':
      return [`${san} looks good if you only count the pieces.`, `But ${enemy} answers ${reply}${checksOf(view)}, and ${standing(chanceAfter, me)}.`];
    case 'missed-mate':
      return [`You could force checkmate, and ${san} lets the chance go.`, `Now ${standing(chanceAfter, me)}.`];
    case 'missed-win':
      return [`${san} misses a chance.`, better.ideas.find(({ idea }) => idea === 'hanging-piece')?.text, chanceGone(view)];
    case 'no-take-back':
      return [`${enemy} has just taken your ${PIECE[view.justLost?.piece ?? 'p']} with the ${victim(view.best)}, and ${san} does not take back.`, change(view)];
    case 'position':
      return [...replyStory(view), change(view)];
    default:
      return [...tacticStory(view, topic), noTakingBack, lossWords(view)];
  }
}

/** 'You lose a knight and get only a pawn for it.' */
function lossWords({ played, me, enemy }: View): string | undefined {
  const { result } = played;
  if (!result || result.winner === me) return undefined;
  if (result.newQueen) return `${NAME[enemy]} gets a new ${result.newQueen}${result.won ? ` and wins ${result.won}` : ''}${result.paid ? ` for ${result.paid}` : ''}.`;
  const start = played.study.steps.filter((step) => step.captured).length > 2 ? 'In the end you' : 'You';
  return result.paid ? `${start} lose ${result.won} and get only ${result.paid} for it.` : `${start} lose ${result.won}.`;
}

function mateLine({ played, enemy, facts, answer, move }: View): Sentences {
  const { steps, mate } = played.study;
  const reply = answer?.move.san ?? '';
  const isGreedy = move?.captured === 'q' || move?.captured === 'r';
  const start = isGreedy ? `You take the ${victim(move)}, but ${NAME[enemy]} answers ${reply}` : `After ${facts.move.san} ${NAME[enemy]} answers ${reply}`;
  if (steps.length === 2 && mate?.isShown) return [`${start}, and that is checkmate.`];
  return [`${start}, and the checkmate cannot be stopped any more.`, mate?.isShown && `The line ends with ${lastOf(steps)?.move.san}.`];
}

function mateDetail({ played, me, enemy }: View): string | undefined {
  const told = mateStory(played);
  if (told) return told;
  const last = lastOf(played.study.steps);
  if (!last?.move.san.endsWith('#')) return undefined;
  const king = squaresOf(last.after, me, 'k')[0] ?? 0;
  const guard = attackers(last.after, last.to, enemy)[0];
  if (guard === undefined || !attackers(last.after, last.to, me).includes(king)) return undefined;
  return `Your king cannot take the ${pieceOn(last.after, last.to)}, because the ${pieceOn(last.after, guard)} protects it.`;
}

/** The piece that takes back was pinned to something bigger, and it moves all the same. */
function brokenPin({ move, answer, played, enemy }: View): string | undefined {
  const line = move && answer && pinOn(move.after, answer.from);
  const [, , greedy, surprise] = played.study.steps;
  if (!line || greedy?.to !== line.behind || !surprise) return undefined;
  return `The ${pieceOn(move.after, answer.from)} looks pinned to the ${pieceOn(move.after, line.behind)} by your ${pieceOn(move.after, line.pinner)}, but after ${greedy.move.san} ${NAME[enemy]} has ${surprise.move.san}.`;
}

function tacticStory(view: View, topic: Topic): Sentences {
  const { played: { study: { steps }, ideas }, enemy, answer, facts } = view;
  const reply = answer?.move.san ?? '';
  const found = ideas.find(({ idea }) => idea === topic);
  const step = found && steps[found.at];
  if (!found || !step) return [...replyStory(view), biggestCapture(view.played, enemy, 'your')];
  const next = steps[found.at + 2];
  const isCheck = topic === 'discovered-attack' && step.move.san.endsWith('+') && next?.captured;
  const isNext = found.at === 3;
  return [
    isNext ? `After ${facts.move.san} ${NAME[enemy]} answers ${reply}, and ${steps[2]?.move.san} is met by ${step.move.san}.` : `${NAME[enemy]} answers ${reply}.`,
    found.at > 3 && `Later comes ${step.move.san}.`,
    found.text,
    isCheck && `You have to answer the check, and then ${next.move.san} takes your ${victim(next)}.`,
  ];
}

/** A tactic that follows after the first piece is taken */
function laterTrick({ played: { ideas, study: { steps } } }: View): string | undefined {
  const trick = ideas.find(({ idea, at }) => at > 1 && ['fork', 'skewer', 'pin', 'discovered-attack', 'trapped-piece'].includes(idea));
  return trick && `Then comes ${steps[trick.at]?.move.san}. ${trick.text}`;
}

/** What the opponent does with the answer */
function replyStory({ enemy, answer, me }: View): Sentences {
  if (!answer) return [];
  const purpose = answer.captured ? undefined : purposes(answer, me).find(({ aim }) => aim === 'attacks')?.text;
  return [`${NAME[enemy]} answers ${answer.move.san}.`, purpose ?? ((answer.captured || answer.move.san.endsWith('+')) && answer.move.text)];
}

/** Names the capture that decides, if it comes after the first answer */
export function biggestCapture({ study: { steps, settled }, result }: Told, by: Color, whose: string): string | undefined {
  const captures = steps.slice(0, settled).filter((step) => step.color === by && step.captured && result?.won.includes(victim(step)));
  const [biggest] = [...captures].sort((a, b) => valueAt(b.before, b.to) - valueAt(a.before, a.to));
  const at = biggest ? steps.indexOf(biggest) : 0;
  return biggest && at > 1 ? `After ${steps[at - 1]?.move.san} comes ${biggest.move.san}, which takes ${whose} ${victim(biggest)}.` : undefined;
}

function chanceGone({ answer, better, enemy, facts, played, me }: View): string {
  const target = better.study.steps.find((step) => step.captured && step.color === me);
  if (answer && target?.to === answer.from) return `After ${facts.move.san} ${NAME[enemy]} brings the ${mover(answer)} away with ${answer.move.san}.`;
  if (!answer || played.result?.winner === me) return stillOrNow(facts, me);
  return `After ${facts.move.san} ${NAME[enemy]} answers ${answer.move.san}, and the chance is gone.`;
}

function stillOrNow({ chanceBefore, chanceAfter }: MomentFacts, me: Color): string {
  const now = standing(chanceAfter, me);
  const still = capital(now.replace(/ (are|is) /, ' $1 still '));
  if (now === standing(chanceBefore, me)) return `${still}.`;
  return now.startsWith('you are') ? `${still}, but less than before.` : `Now ${now}.`;
}

function checksOf({ played, enemy }: View): string {
  const checks = played.study.steps.filter((step) => step.color === enemy && step.move.san.endsWith('+')).length;
  return checks > 2 ? `, gives check ${times(checks)} in this line` : '';
}

/** 'a knight for a pawn', if the opponent gives something up and the engine finds it worth the price */
function sacrifice({ played: { study: { doubtful, steps } }, me, enemy }: View): string | undefined {
  const taken = (color: Color) => steps.flatMap((step) => (step.color === color && step.captured ? [step.captured] : []));
  const { [me]: given, [enemy]: back } = compare(taken('white'), taken('black'));
  if (doubtful !== me || given.length === 0) return undefined;
  return back.length > 0 ? `${pieces(given)} for ${pieces(back)}` : pieces(given);
}

/** Both sides take on one square, and what they take is worth the same. A piece that was taken before and not taken back makes it a loss. */
function isTrade({ move, answer, played, justLost }: View): boolean {
  if (!answer || (justLost && to(move) !== justLost.on)) return false;
  const back = played.study.steps[2];
  const [first, second] = back?.to === answer.to ? [answer, back] : [move, answer];
  if (!first?.captured || !second.captured || second.to !== first.to || first.promotion) return false;
  return VALUE[first.captured] === VALUE[second.captured];
}

function change(view: View): string {
  const { facts: { mark, chanceBefore, chanceAfter }, me, enemy, played, justLost, answer } = view;
  const [before, after] = [wasStanding(chanceBefore, me), standing(chanceAfter, me)];
  const gift = sacrifice(view);
  const start = gift ? `${NAME[enemy]} gives up ${gift}, and it is worth it: `
    : isTrade(view) ? 'That is only a trade, but '
    : played.study.doubtful || justLost || answer?.captured ? '' : 'You lose nothing at once, but ';
  const isSame = before === wasStanding(chanceAfter, me);
  return capital(isSame ? `${start}your position gets ${mark === '?!' ? 'a little ' : ''}worse.` : `${start}before this move ${before}, and now ${after}.`);
}
