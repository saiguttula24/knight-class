import { Injectable, signal } from '@angular/core';

/** Where the visitor is. Every place has an address, so links and the back button work. */
export type Place =
  | { page: 'home' | 'join' | 'match' | 'about' }
  /** A king of the visitor that is being won back */
  | { page: 'king'; id: string }
  /** The king of the day, '2026-12-27' */
  | { page: 'day'; day: string }
  /** One of the famous games that everybody can win back */
  | { page: 'famous'; id: string }
  /** A king that somebody has sent */
  | { page: 'friend'; code: string }
  /** The whole game, move by move */
  | { page: 'game'; id: string };

/** Links from the first version of the page. They named a game and nothing else. */
const OLD = ['knight-forks', 'opera-1858', 'vienna-1910', 'deep-blue-1997'];
const DAY = /^\d{4}-\d\d-\d\d$/;

export function readAddress(hash: string): Place {
  const [word, ...rest] = decode(hash.replace(/^#/, '')).split('/');
  const name = rest.join('/');
  if (word === 'add') return { page: 'join' };
  if (word === 'play') return { page: 'match' };
  if (word === 'about') return { page: 'about' };
  if (word === 'king' && name) return { page: 'king', id: name };
  if (word === 'day' && DAY.test(name)) return { page: 'day', day: name };
  if (word === 'famous' && name) return { page: 'famous', id: name };
  if (word === 'try' && name) return { page: 'friend', code: name };
  if (word === 'game' && name) return { page: 'game', id: name };
  if (OLD.includes(word)) return { page: 'game', id: word };
  return { page: 'home' };
}

/** What follows after the name of the website */
export function writeAddress(place: Place): string {
  switch (place.page) {
    case 'home':
      return '#';
    case 'join':
      return '#add';
    case 'match':
      return '#play';
    case 'about':
      return '#about';
    case 'king':
      return `#king/${encodeURI(place.id)}`;
    case 'day':
      return `#day/${place.day}`;
    case 'famous':
      return `#famous/${encodeURI(place.id)}`;
    case 'friend':
      return `#try/${encodeURI(place.code)}`;
    case 'game':
      return `#game/${encodeURI(place.id)}`;
  }
}

/** A broken link must not break the page. */
function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return '';
  }
}

@Injectable({ providedIn: 'root' })
export class Address {
  private readonly current = signal(readAddress(location.hash), {
    equal: (a, b) => writeAddress(a) === writeAddress(b),
  });
  readonly place = this.current.asReadonly();

  constructor() {
    // Other sites put things behind a question mark. With them, every link of this page would load it once more.
    if (location.search) history.replaceState(null, '', location.pathname + location.hash);
    addEventListener('hashchange', () => this.current.set(readAddress(location.hash)));
  }

  go(place: Place): void {
    if (writeAddress(place) === writeAddress(this.current())) return;
    history.pushState(null, '', this.linkTo(place));
    this.current.set(place);
  }

  /** For a place that takes the turn of another one: the back button does not stop at the one before. */
  replace(place: Place): void {
    history.replaceState(null, '', this.linkTo(place));
    this.current.set(place);
  }

  /** From one king to the next: the back button leads to the shelf, also after many of them. */
  goOn(place: Place): void {
    return this.current().page === 'home' ? this.go(place) : this.replace(place);
  }

  /** The whole address, to send it to somebody */
  shareable = (place: Place): string => new URL(this.linkTo(place), location.href).href;

  private linkTo = (place: Place): string =>
    place.page === 'home' ? location.pathname : writeAddress(place);
}
