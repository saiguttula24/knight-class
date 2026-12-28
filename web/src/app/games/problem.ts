import type { Site } from './game';

/**
 * busy: the site asked us to wait. Until a minute has passed, nobody asks it again.
 * offline: no connection, or the site does not answer.
 * not-found: nobody has this name, or there is no such game.
 * not-supported: no finished game of normal chess, or the site does not hand it out.
 * unreadable: the text is no game, and `message` is a sentence for the visitor that says what is wrong. With a site,
 * its answer makes no sense.
 */
export type Reason = 'busy' | 'offline' | 'not-found' | 'not-supported' | 'unreadable';

/** reason: what the page can tell the visitor. site: which one of the two it is about. */
export class GamesProblem extends Error {
  override name = 'GamesProblem';

  constructor(
    readonly reason: Reason,
    message: string,
    readonly site?: Site,
  ) {
    super(message);
  }
}
