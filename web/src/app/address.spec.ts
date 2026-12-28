import { TestBed } from '@angular/core/testing';
import { Address, type Place, readAddress, writeAddress } from './address';

describe('the address', () => {
  const places: Place[] = [
    { page: 'home' },
    { page: 'join' },
    { page: 'match' },
    { page: 'about' },
    { page: 'king', id: 'lichess:q7ZvsdUF' },
    { page: 'day', day: '2026-12-27' },
    { page: 'famous', id: 'reti-1910' },
    { page: 'friend', code: '4kQz0fA1' },
    { page: 'game', id: 'chess.com:1234567890' },
  ];

  it('leads back to the place that it was written for', () => {
    for (const place of places) expect(readAddress(writeAddress(place))).toEqual(place);
  });

  it('still opens the games of the first version', () => {
    for (const id of ['knight-forks', 'opera-1858', 'vienna-1910', 'deep-blue-1997']) {
      expect(readAddress(`#${id}`)).toEqual({ page: 'game', id });
    }
  });

  it('leads home if nobody knows it', () => {
    for (const hash of [
      '',
      '#',
      '#my-game',
      '#king',
      '#king/',
      '#day/tomorrow',
      '#%E0%A4%A',
      '#toString',
    ]) {
      expect(readAddress(hash)).toEqual({ page: 'home' });
    }
  });

  it('forgets what other sites have put behind a question mark', () => {
    history.replaceState(null, '', '/?from=a-friend#about');
    expect(TestBed.inject(Address).place()).toEqual({ page: 'about' });
    expect([location.search, location.hash]).toEqual(['', '#about']);
    history.replaceState(null, '', '/');
  });

  it('has the shelf right before the last of many kings, for the back button', () => {
    const address = TestBed.inject(Address);
    const steps = history.length;
    for (const id of ['a', 'b', 'c']) address.goOn({ page: 'king', id });
    expect([location.hash, history.length - steps]).toEqual(['#king/c', 1]);
    history.replaceState(null, '', '/');
  });
});
