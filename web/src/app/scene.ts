import { computed, inject, Injectable } from '@angular/core';
import { describeMove } from '../../../api/src/chess';
import { other } from '../../../api/src/chess/board';
import { NAME } from '../../../api/src/chess/words';
import type { Color } from '../../../api/src/contract';
import { afterMove, type BoardView, still } from './board/board-view';
import { Ceremony } from './finale/ceremony';
import { saySearch } from './join/words';
import type { KingState } from './king/king';
import { Kings } from './kings/kings';
import { inMoment, START } from './lesson/board-view';
import { fresh, showAnswer } from './lesson/steps';
import { LessonStore } from './lesson/store';
import { Playing } from './match/playing';
import { matchHeadline } from './match/words';
import { Shown } from './text/shown';
import type { Attempt } from './visit/attempt';
import { Guests } from './visit/guests';
import { drawEnd } from './visit/pictures';
import { startOf } from './visit/task';
import { type Screen, Visit } from './visit/visit';
import { headline, sayGuest, sayOpponent, sayOutcome, sayWho, sayWhose } from './visit/words';

interface Words {
  title: string;
  line: string;
}

/** Two big kings on the place of the board */
interface DuelView {
  words: readonly [string, string];
  isSaid: boolean;
  side: Color;
  mine: KingState;
  theirs: KingState;
}

const WORDS: Partial<Record<Screen, Words>> = {
  join: { title: 'Your games', line: '' },
  about: { title: 'How it works', line: '' },
};

/** These pages have no position to show. */
const DUELS: Partial<Record<Screen, DuelView>> = {
  join: { words: ['Lost', 'a game?'], isSaid: true, side: 'white', mine: 'down', theirs: 'up' },
  about: { words: ['Knight', 'Class'], isSaid: true, side: 'white', mine: 'firm', theirs: 'up' },
};

function sayVictory(isMatch: boolean, isHeld: boolean): DuelView['words'] {
  if (isMatch) return ['You', 'won.'];
  return isHeld ? ['You', 'saved it.'] : ['You won', 'it back.'];
}

/** What stands above the board and on it, on every page */
@Injectable({ providedIn: 'root' })
export class Scene {
  private readonly visit = inject(Visit);
  private readonly playing = inject(Playing);
  private readonly lesson = inject(LessonStore);
  private readonly shown = inject(Shown);
  private readonly ceremony = inject(Ceremony);
  private readonly guests = inject(Guests);
  private readonly kings = inject(Kings);

  readonly side = computed<Color>(() => {
    const [screen, attempt, king] = [this.visit.screen(), this.visit.attempt(), this.visit.king()];
    if (screen === 'match') return this.playing.side();
    if (screen === 'lesson') return this.lesson.side();
    return (attempt?.task ?? king ?? this.guests.sent())?.game.side ?? 'white';
  });

  readonly board = computed<BoardView>(() => {
    const [screen, move] = [this.visit.screen(), this.shown.move()];
    if (move) return afterMove(move);
    if (screen === 'match') return this.playing.board();
    if (screen === 'lesson') return this.lesson.board();
    const [attempt, king] = [this.visit.attempt(), this.visit.king()];
    const facts = attempt?.task.point.facts;
    if (facts && this.visit.isReviewing()) return inMoment(facts, showAnswer(fresh()));
    if (attempt) return attempt.board();
    return king ? drawEnd(king.game) : this.drawGuest();
  });

  readonly words = computed<Words>(() => {
    const [screen, attempt] = [this.visit.screen(), this.visit.attempt()];
    if (screen === 'match') return matchHeadline(this.playing.state());
    if (screen === 'lesson') return this.sayGame();
    const fixed = WORDS[screen];
    if (fixed) return fixed;
    if (!attempt) return this.sayWaiting();
    return screen === 'finale' ? this.sayEnd(attempt) : this.sayKing(attempt);
  });

  readonly duel = computed<DuelView | undefined>(() => {
    const [screen, act] = [this.visit.screen(), this.ceremony.act()];
    const fixed = DUELS[screen];
    if (fixed) return fixed;
    if (!act || act === 'last-move' || this.visit.isReviewing()) return undefined;
    const [isMatch, isHeld] = [screen === 'match', this.ceremony.isHeld()];
    const isLying = !isMatch && (act === 'closer' || act === 'fall');
    return {
      words: sayVictory(isMatch, isHeld),
      isSaid: act === 'words',
      side: this.side(),
      mine: isLying ? 'down' : 'up',
      theirs: isHeld || act === 'closer' ? 'up' : 'down',
    };
  });

  /** Without a king of the visitor. Nobody has to wait for the engine: the king of a friend can be played before it is awake. */
  private drawGuest(): BoardView {
    const [sent, early] = [this.guests.sent(), this.visit.early()];
    // Whoever has saved everything can begin a new game right here.
    const isDone = this.kings.shelf().length > 0 && !this.guests.isLoading();
    if (!sent)
      return {
        ...still(START, 'Chess board. The starting position.'),
        movable: isDone && this.visit.screen() === 'home' ? 'white' : null,
      };
    const { fen } = startOf({ game: sent.game, point: { ply: sent.ply } });
    return early
      ? afterMove(describeMove(fen, early))
      : { ...still(fen, 'Chess board. It is your turn.'), movable: sent.game.side };
  }

  private sayKing({ task, isFound }: Attempt): Words {
    const line = sayWhose(task, Date.now());
    if (isFound()) return { title: 'It stands again.', line };
    const isLookedAt = this.visit.screen() === 'home' && task.kind === 'own';
    if (isLookedAt && this.visit.king()?.wonBackAt)
      return { title: 'This king stands again.', line };
    return headline(task, Date.now());
  }

  private sayEnd({ task, state }: Attempt): Words {
    if (this.visit.isReviewing())
      return { title: task.point.words!.title, line: sayWhose(task, Date.now()) };
    const { kind, clean } = state().ending!;
    const opponent = sayOpponent(task.game) || NAME[other(task.game.side)];
    const title = {
      mate: 'Checkmate.',
      'gave-up': `${opponent.replace(/^the /, 'The ')} gives up.`,
      held: 'Still in the game.',
    }[kind];
    return { title, line: sayOutcome(task.kind, clean) };
  }

  private sayGame(): Words {
    if (this.lesson.page() === 'missing') return { title: 'No game here', line: '' };
    return { title: this.lesson.title() || 'One moment.', line: 'The whole game' };
  }

  /** The engine has not looked at the king yet, or there is none. */
  private sayWaiting(): Words {
    const [king, sent] = [this.visit.king(), this.guests.sent()];
    if (king) return { title: 'Where did it go wrong?', line: sayWho(king, Date.now()) };
    if (sent) return sayGuest('friend', sent.game);
    if (this.visit.problem()) return { title: 'No king here', line: '' };
    if (this.visit.screen() !== 'home') return { title: 'Can you save this king?', line: '' };
    const count = this.kings.shelf().length;
    if (count === 0 || this.guests.isLoading())
      return { title: 'One moment.', line: saySearch(this.kings.search()) };
    return {
      title: count === 1 ? 'Your king stands.' : 'All your kings stand.',
      line: 'Tomorrow there is a new king.',
    };
  }
}
