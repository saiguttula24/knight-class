import type { Pattern, Pupil, SealedNote } from '../contract';
import { NoteBook } from './note-book';

let count = 0;
const sealed = (willSee: boolean, pattern: Pattern = 'fork', pupil: Pupil = 'you'): SealedNote => ({
  note: {
    pupil,
    pattern,
    willSee,
    text: 'You will see it.',
    writtenAt: '2026-12-28T17:00:00.000Z',
  },
  secret: '00',
  seal: `${++count}`.padStart(64, '0'),
});

describe('the book of notes', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('counts which notes were right, also on the next visit', () => {
    const book = new NoteBook('you');
    expect(book.score()).toEqual({ right: 0, wrong: 0 });
    book.add(sealed(false), false);
    book.add(sealed(true), true);
    book.add(sealed(false), true);
    expect(book.score()).toEqual({ right: 2, wrong: 1 });
    expect(new NoteBook('you').score()).toEqual({ right: 2, wrong: 1 });
  });

  it('counts a note only once, however often it is opened', () => {
    const [book, note] = [new NoteBook('you'), sealed(true)];
    book.add(note, true);
    book.add(note, true);
    expect(book.score()).toEqual({ right: 1, wrong: 0 });
  });

  it('keeps the practice player apart, and begins with it anew every time', () => {
    const [mine, practice] = [new NoteBook('you'), new NoteBook('practice')];
    mine.add(sealed(true), false);
    practice.add(sealed(false, 'fork', 'practice'), false);
    expect([mine.score(), practice.score()]).toEqual([
      { right: 0, wrong: 1 },
      { right: 1, wrong: 0 },
    ]);
    expect(new NoteBook('you').score()).toEqual({ right: 0, wrong: 1 });
    expect(new NoteBook('practice').score()).toEqual({ right: 0, wrong: 0 });
    expect(new NoteBook('practice').last('fork')).toBeUndefined();
  });

  it('knows the last game about a pattern, and how long ago it was', () => {
    const book = new NoteBook('you');
    expect(book.last('fork')).toBeUndefined();
    book.add(sealed(false, 'fork'), false);
    book.add(sealed(false, 'fork'), true);
    book.add(sealed(false, 'pin'), false);
    expect(book.last('fork')).toEqual({ wasSeen: true, gamesAgo: 1 });
    expect(book.last('pin')).toEqual({ wasSeen: false, gamesAgo: 0 });
  });

  it('keeps what another tab has written', () => {
    const [here, there] = [new NoteBook('you'), new NoteBook('you')];
    here.add(sealed(true), true);
    there.add(sealed(true), false);
    expect(there.score()).toEqual({ right: 1, wrong: 1 });
    expect(new NoteBook('you').score()).toEqual({ right: 1, wrong: 1 });
  });

  it('leaves out what is broken', () => {
    new NoteBook('you').add(sealed(true), true);
    const [good] = JSON.parse(localStorage.getItem('knight-class-notes')!);
    const broken = [null, 7, {}, { ...good, pattern: 'skewer' }, { ...good, wasSeen: 'yes' }];
    localStorage.setItem('knight-class-notes', JSON.stringify([...broken, good]));
    expect(new NoteBook('you').score()).toEqual({ right: 1, wrong: 0 });
    for (const text of ['', '{', 'null', '{"a":1}']) {
      localStorage.setItem('knight-class-notes', text);
      expect(new NoteBook('you').score()).toEqual({ right: 0, wrong: 0 });
    }
  });

  it('counts until the page is closed if the browser keeps nothing', () => {
    vi.spyOn(globalThis, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('Access is denied', 'SecurityError');
    });
    const book = new NoteBook('you');
    book.add(sealed(true), true);
    book.add(sealed(true), false);
    expect(book.score()).toEqual({ right: 1, wrong: 1 });
  });

  it('writes everything as soon as there is room again', () => {
    const book = new NoteBook('you');
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('The quota has been exceeded', 'QuotaExceededError');
    });
    book.add(sealed(true), true);
    full.mockRestore();
    book.add(sealed(true), true);
    expect(new NoteBook('you').score()).toEqual({ right: 2, wrong: 0 });
  });
});
