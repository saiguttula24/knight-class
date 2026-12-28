import { Film } from './film';

describe('a film', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const pictures = [
    { view: 'one', time: 100 },
    { view: 'two', time: 50 },
  ];

  it('shows one picture after the other and ends with none', async () => {
    const film = new Film<string>();
    let isOver = false;
    void film.show(pictures).then(() => (isOver = true));
    expect(film.now()).toBe('one');
    await vi.advanceTimersByTimeAsync(100);
    expect(film.now()).toBe('two');
    expect(isOver).toBe(false);
    await vi.advanceTimersByTimeAsync(50);
    expect(film.now()).toBeUndefined();
    expect(isOver).toBe(true);
  });

  it('ends at once when somebody cuts it', async () => {
    const film = new Film<string>();
    const end = film.show(pictures);
    film.cut();
    await end;
    await vi.advanceTimersByTimeAsync(500);
    expect(film.now()).toBeUndefined();
  });

  it('gives way to the next one', async () => {
    const film = new Film<string>();
    const first = film.show(pictures);
    void film.show([{ view: 'other', time: 500 }]);
    await first;
    await vi.advanceTimersByTimeAsync(200);
    expect(film.now()).toBe('other');
  });
});
