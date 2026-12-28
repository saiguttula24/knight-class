import { NOTHING, type Memory } from './memory';
import { Notebook } from './notebook';
import { keptKing } from './samples';

const memory: Memory = { players: [], kings: [keptKing('lichess:1')], spares: [] };
const empty: Memory = { ...memory, kings: [] };

describe('the memory of the browser', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('is empty at the first visit, and there again at the next one', () => {
    const notebook = new Notebook();
    expect(notebook.memory()).toBe(NOTHING);
    notebook.change(() => memory);
    expect(new Notebook().memory()).toEqual(memory);
  });

  it('knows what another tab has written before it changes anything', () => {
    const [here, there] = [new Notebook(), new Notebook()];
    here.change(() => memory);
    there.change(({ kings, ...rest }) => ({ ...rest, kings: [...kings, keptKing('lichess:2')] }));
    here.look();
    expect(here.memory().kings).toHaveLength(2);
  });

  it('hands out the same objects as long as nothing has changed', () => {
    const notebook = new Notebook();
    notebook.change(() => memory);
    expect(notebook.look()).toBe(memory);
  });

  it('works until the page is closed if the storage is full, and is saved when there is room again', () => {
    const notebook = new Notebook();
    notebook.change(() => empty);
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('The quota has been exceeded', 'QuotaExceededError');
    });
    notebook.change(() => memory);
    expect(notebook.look()).toBe(memory);
    expect(new Notebook().memory()).toEqual(empty);
    full.mockRestore();
    notebook.change((known) => ({ ...known }));
    expect(new Notebook().memory()).toEqual(memory);
  });

  it('works until the page is closed if the browser forbids it', () => {
    vi.spyOn(globalThis, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('Access is denied', 'SecurityError');
    });
    const notebook = new Notebook();
    notebook.change(() => memory);
    expect(notebook.look()).toBe(memory);
    notebook.forget();
    expect(notebook.look()).toBe(NOTHING);
  });

  it('forgets everything, also what the rest of the page has written', () => {
    localStorage.setItem('sound', 'off');
    const [here, there] = [new Notebook(), new Notebook()];
    here.change(() => memory);
    there.look();
    here.forget();
    expect(localStorage.length).toBe(0);
    expect([here.look(), there.look()]).toEqual([NOTHING, NOTHING]);
  });
});
