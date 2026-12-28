import type { Idea } from '../../contract';
import { squaresOf } from '../board';
import { purposes } from '../purpose';
import { NAME } from '../words';
import { from, mover, pick, to, trappedPiece } from './phrases';
import type { Topic, View } from './topic';

/** Leads to the better move with a question, and names neither the move nor its square. */
export function hintOf(topic: Topic, view: View, index: number): string {
  const enemy = NAME[view.enemy];
  const { better, best, me, facts, justLost, move } = view;
  const { san } = facts.move;
  if (better.mateBy === me) {
    return best?.move.san.endsWith('+') ? 'You can force checkmate here. Which check starts it?' : 'You can force checkmate here. How do you take the last squares from the king?';
  }
  if (topic === 'ignored-mate') return `What does ${enemy} threaten in this position?`;
  if (better.result?.winner === me) return chanceHint(view, index);
  if (facts.dangers[0]?.startsWith('You are in check')) return 'You are in check. Which ways out do you have, and which one costs the least?';
  if (justLost && best && to(best) === justLost.on && to(move) !== justLost.on) return `${enemy} has just taken something. What can you do about it?`;
  if (topic === 'ignored-danger') {
    return pick(['Something of yours is in danger. What is it, and how can you help?', `What does ${enemy} attack right now?`, 'Look at your own side first. What needs help?'], index);
  }
  const questions: Partial<Record<Topic, string>> = {
    'stalemate': `Which moves does ${enemy} have left after ${san}?`,
    'allowed-mate': `Which checks does ${enemy} have after ${san}?`,
    'back-rank': 'Where can your king go if it gets a check on its back row?',
    'trapped-piece': `After ${san}, look at your ${trappedPiece(view.played.ideas)}. Which squares can it still go to?`,
    'unsafe-square': `Who can take your ${mover(move)} after ${san}?`,
    'bad-trade': `Count it to the end: what do you get with ${san}, and what do you give?`,
    'left-post': `What does your ${mover(move)} on ${from(move)} protect?`,
    'opened-line': `Which line opens when your ${mover(move)} leaves ${from(move)}?`,
    'fork': `After ${san}, which two of your pieces can ${enemy} attack with one move?`,
    'skewer': `After ${san}, which of your pieces stand on one line?`,
    'discovered-attack': `Which of ${enemy}'s pieces stands in the way of another one? What happens if it moves?`,
    'pin': 'Which of your pieces cannot move freely?',
    'removes-defender': `After ${san}, which of your pieces has to protect too much?`,
    'promotion': `How can you stop ${enemy}'s pawn before it reaches the last row?`,
  };
  return questions[topic] ?? quietHint(view);
}

function chanceHint(view: View, index: number): string {
  const { better, best } = view;
  const name = NAME[view.enemy];
  const hints: Partial<Record<Idea, string>> = {
    'fork': 'Which of your pieces can attack two things at the same time?',
    'skewer': `Which two of ${name}'s pieces stand on one line?`,
    'discovered-attack': 'Which of your pieces stands in the way of another one? What happens if it moves?',
    'double-check': 'Which of your pieces stands in the way of another one? What happens if it moves?',
    'pin': `Which of ${name}'s pieces cannot move freely?`,
    'removes-defender': `Which of ${name}'s pieces has an important job, and what happens without it?`,
    'trapped-piece': `Which of ${name}'s pieces has hardly any squares left?`,
    'hanging-piece': pick([`Something of ${name}'s is not safe. What is it?`, `What can you take here, and does ${name} protect it well enough?`, `Look at everything that you attack. What can ${name} not hold?`], index),
    'promotion': 'Which of your pawns is close to the last row, and what still stops it?',
  };
  const hint = [...better.ideas].sort((a, b) => a.at - b.at).map(({ idea }) => hints[idea]).find(Boolean);
  if (hint) return hint;
  // A question about checks and captures would lead away from a quiet move.
  const isForcing = best?.captured || /[+#]$/.test(best?.move.san ?? '');
  return isForcing ? 'There is something to win here. Which checks and captures do you have?' : quietHint(view);
}

function quietHint({ best, me, enemy, facts, board }: View): string {
  const name = NAME[enemy];
  const purpose = best ? purposes(best, me)[0] : undefined;
  const atHome = squaresOf(board, me).filter((square) => 'nb'.includes(board[square]?.kind ?? '') && (me === 'white' ? square < 8 : square > 55)).length;
  if (purpose?.aim === 'stops-mate') return `What does ${name} threaten in this position?`;
  if (purpose?.aim === 'helps') return 'Something of yours needs help. What is it?';
  if (best?.captured) return 'Which captures do you have here, and what happens after each of them?';
  if (purpose?.aim === 'attacks') return `Which of ${name}'s pieces can you attack, so that ${name} has to react?`;
  if (purpose?.aim === 'develops' && atHome > 1) return 'Which of your knights and bishops still stand at home? Bring out the one that helps most.';
  if (purpose?.aim === 'castles') return 'How safe is your king in the middle?';
  // Without a mistake, the move of the facts is the best one, and its name would give it away.
  if (best?.move.uci === facts.move.uci) return `What would ${name} like to do next, and which move makes that harder?`;
  return `What is ${name}'s best answer to ${facts.move.san}?`;
}
