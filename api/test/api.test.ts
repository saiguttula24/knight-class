import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { afterEach, beforeEach, describe, mock, test } from 'node:test';
import { createStandIn, type Mode } from '../scripts/stand-in';
import { createModel, FreeUsageUsedUp, isModelAvailable, type AskModel, type ChatMessage } from '../src/agent/model';
import type { CoachEvent, Status } from '../src/contract';
import { createLimits } from '../src/store/limits';
import { createMemoryStore } from '../src/store/memory-store';
import { getDatabaseName, remember } from '../src/store/mongo-store';
import type { Store } from '../src/store/store';
import { playMode } from './helpers/models';
import { missedFork, pinnedPawn } from './helpers/scenes';
import { listen, readEvents, startApi } from './helpers/server';

const moves = pinnedPawn.game.moves.map(({ uci }) => uci);
const lesson = { moves, side: 'white', plies: [missedFork.facts.ply, pinnedPawn.facts.ply] };
const question = { moves, side: 'white', ply: missedFork.facts.ply, question: 'Why not take the pawn on c7?' };

let api: Awaited<ReturnType<typeof startApi>>, errors: ReturnType<typeof mock.method>;
const start = async (...options: Parameters<typeof startApi>) => (api = await startApi(...options));
const get = (path: string, address = '203.0.113.7') => fetch(`${api.url}${path}`, { headers: { 'x-forwarded-for': address } });
const post = (path: string, body: unknown, address = '203.0.113.7', signal?: AbortSignal) => fetch(`${api.url}${path}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'x-forwarded-for': address }, body: typeof body === 'string' ? body : JSON.stringify(body), signal,
});
const getStatus = async (address?: string) => (await get('/api/status', address)).json() as Promise<Status>;
const last = async (response: Response) => (await readEvents(response)).at(-1)!;
const readMessage = async (response: Response) => ((await response.json()) as { message: string }).message;
const failWith = (error: Error) => (): AskModel => () => Promise.reject(error);

beforeEach(() => {
  mock.method(console, 'log', () => {});
  errors = mock.method(console, 'error', () => {});
});
afterEach(async () => {
  await api?.close();
  mock.restoreAll();
});

test('unknown addresses are answered with a message', async () => {
  await start();
  for (const path of ['/api/examples', '/api/other', '/']) {
    const response = await get(path);
    assert.equal(response.status, 404, path);
    assert.match(await readMessage(response), /does not exist/);
  }
});

describe('a lesson', () => {
  test('sends the facts of the engine before the AI starts, then the lesson', async () => {
    await start();
    const response = await post('/api/lessons', lesson);
    assert.match(response.headers.get('content-type') ?? '', /^application\/x-ndjson/);
    const events = await readEvents(response), types = events.map(({ type }) => type);
    assert.deepEqual(types.slice(0, 3), ['step', 'facts', 'step']);
    const end = events.at(-1)!;
    assert.ok(end.type === 'lesson');
    assert.equal(end.left, 5);
    assert.deepEqual(end.lesson.moments.map(({ facts, explanation }) => [facts.move.san, facts.better.moves[0]?.san, explanation.by]), [['Nxb6', 'Ne7+', 'coach'], ['h3', 'Re1', 'coach']]);
    assert.deepEqual(await getStatus(), { available: true, left: { lessons: 5, questions: 10 } });
  });

  test('is refused with a reason if the game or the moves make no sense', async () => {
    await start();
    const rows: [body: unknown, message: RegExp][] = [
      ['{', /valid JSON/], [[], /list of moves/], [{ ...lesson, moves: 'e2e4' }, /list of moves/], [{ ...lesson, moves: [1] }, /list of moves/], [{ ...lesson, moves: [] }, /no moves/],
      [{ ...lesson, moves: ['e2e5'] }, /not possible/], [{ ...lesson, moves: Array(301).fill('e2e4') }, /too long/], [{ ...lesson, side: 'both' }, /"white" or "black"/],
      [{ ...lesson, plies: [] }, /one to 3 moves/], [{ ...lesson, plies: [1, 3, 5, 7] }, /one to 3 moves/], [{ ...lesson, plies: [2] }, /not moves of White/], [{ ...lesson, plies: [999] }, /not moves of White/],
      [{ ...lesson, plies: ['23'] }, /not moves of White/], [{ ...lesson, more: 'x'.repeat(20_000) }, /too much/],
    ];
    for (const [body, message] of rows) {
      const response = await post('/api/lessons', body);
      assert.ok(response.status >= 400 && response.status < 500, String(message));
      assert.match(await readMessage(response), message);
    }
    assert.equal((await getStatus()).left.lessons, 6);
  });

  test('is not given for good moves, but counts, because the engine had to work', async () => {
    await start();
    const end = await last(await post('/api/lessons', { ...lesson, plies: [1] }));
    assert.deepEqual(end, { type: 'error', text: 'The engine sees no mistake in these moves, so there is nothing to explain.' });
    assert.equal((await getStatus()).left.lessons, 5);
  });

  test('comes six times a day for every visitor', async () => {
    let now = new Date('2026-12-27T20:00:00Z');
    await start({ now: () => now, store: createMemoryStore(() => now) });
    for (const left of [5, 4, 3, 2, 1, 0]) assert.equal((await last(await post('/api/lessons', lesson)) as { left: number }).left, left);
    assert.match((await last(await post('/api/lessons', lesson)) as { text: string }).text, /used your 6 lessons for today/);
    assert.equal((await last(await post('/api/lessons', lesson, '198.51.100.1'))).type, 'lesson');
    now = new Date('2026-12-28T00:00:01Z');
    assert.equal((await getStatus()).left.lessons, 6);
  });

  test('does not count if the AI or the engine fails', async () => {
    await start({ createModel: failWith(new Error('secret detail')) });
    const events = await readEvents(await post('/api/lessons', lesson)), end = events.at(-1) as { text: string };
    assert.ok(events.some(({ type }) => type === 'facts'), 'the visitor still gets the facts');
    assert.match(end.text, /could not finish this lesson\. It does not count/);
    assert.doesNotMatch(JSON.stringify(events), /secret/);
    assert.equal((await getStatus()).left.lessons, 6);
    await api.close();

    await start({ engine: { evaluate: () => Promise.reject(new Error('The engine files are missing')), close() {} } });
    assert.equal((await last(await post('/api/lessons', lesson))).type, 'error');
    assert.equal((await getStatus()).left.lessons, 6);
  });

  test('costs nothing more when the visitor leaves', async () => {
    let signal: AbortSignal | undefined;
    const asked = new EventTarget();
    await start({ createModel: () => (_messages, _tools, stop) => new Promise((_, reject) => {
      signal = stop;
      stop?.addEventListener('abort', () => reject(stop.reason));
      asked.dispatchEvent(new Event('asked'));
    }) });
    const leave = new AbortController(), response = post('/api/lessons', lesson, undefined, leave.signal).then((answer) => answer.text());
    await once(asked, 'asked');
    leave.abort();
    await assert.rejects(response, { name: 'AbortError' });
    if (!signal!.aborted) await once(signal!, 'abort');
    assert.equal((await getStatus()).left.lessons, 5, 'who leaves has used the lesson');
    assert.equal(errors.mock.callCount(), 0);
  });
});

describe('a question', () => {
  test('is answered', async () => {
    await start();
    const events = await readEvents(await post('/api/questions', question)), end = events.at(-1)!;
    assert.ok(end.type === 'answer');
    assert.equal(end.answer.question, question.question);
    assert.match(end.answer.text, /12\. Nxc7/);
    assert.equal(end.left, 9);
  });

  test('needs a text of up to 200 characters about a move of this side', async () => {
    await start();
    for (const [body, message] of [[{ ...question, question: ' ' }, /Write a question/], [{ ...question, question: 7 }, /Write a question/], [{ ...question, question: 'a'.repeat(201) }, /up to 200 characters/], [{ ...question, ply: 2 }, /not moves of White/]] as const) {
      const response = await post('/api/questions', body);
      assert.equal(response.status, 400);
      assert.match(await readMessage(response), message);
    }
  });
});

describe('the free amount', () => {
  test('stops all lessons when this project has used its share', async () => {
    await start({ createModel: () => async (...request) => ({ ...(await playMode('good').askModel(...request)), units: 600 }) });
    assert.equal((await last(await post('/api/lessons', lesson))).type, 'lesson');
    assert.deepEqual(await getStatus('198.51.100.1'), { available: false, left: { lessons: 6, questions: 10 } });
    const end = await last(await post('/api/questions', question, '198.51.100.1'));
    assert.equal(end.type, 'used-up');
    assert.match((end as { text: string }).text, /midnight UTC/);
    assert.equal((await getStatus('198.51.100.1')).left.questions, 10);
  });

  test('is closed for everybody when Cloudflare says that it is gone', async () => {
    await start({ createModel: failWith(new FreeUsageUsedUp()) });
    assert.equal((await last(await post('/api/lessons', lesson))).type, 'used-up');
    assert.equal((await getStatus()).available, false);
  });

  test('needs a store that can count', async () => {
    const broken: Store = { add: () => Promise.reject(new Error('down')), read: () => Promise.reject(new Error('down')) };
    await start({ store: broken });
    assert.deepEqual(await getStatus(), { available: false, left: { lessons: 0, questions: 0 } });
    assert.equal((await last(await post('/api/lessons', lesson))).type, 'error');
  });

  test('is not touched without the settings for the AI', async () => {
    await start({ isModelAvailable: () => false });
    assert.equal((await getStatus()).available, false);
    const response = await post('/api/lessons', lesson);
    assert.equal(response.status, 503);
    assert.match(await readMessage(response), /not set up/);
  });

  test('stores no addresses', async () => {
    const keys: string[] = [], store = createMemoryStore();
    const limits = createLimits({ read: store.read, add: (key, ...rest) => (keys.push(key), store.add(key, ...rest)) });
    await limits.take('lessons', '203.0.113.7');
    assert.match(keys[0]!, /^lessons [0-9a-f]{64}$/);
  });
});

describe('the store', () => {
  test('forgets a connection that failed', async () => {
    let attempts = 0;
    const load = remember(async () => (++attempts === 1 ? Promise.reject(new Error('down')) : 'connected'));
    await assert.rejects(load());
    assert.deepEqual([await load(), await load(), attempts], ['connected', 'connected', 2]);
  });

  test('has a database of its own if the address names none', () => {
    assert.equal(getDatabaseName('mongodb+srv://host/?retryWrites=true'), 'KnightClass');
    assert.equal(getDatabaseName('mongodb://host/Other'), undefined);
  });
});

describe('the AI', () => {
  const messages: ChatMessage[] = [{ role: 'system', content: 'Rules' }, { role: 'user', content: 'Hello' }];
  const saved = { ...process.env };
  let servers: { close: () => void }[] = [];
  afterEach(() => {
    servers.forEach((server) => server.close());
    servers = [];
    process.env = { ...saved };
  });
  const use = async (mode: Mode, delay = 0) => {
    const { url, server } = await listen(createStandIn(mode, delay));
    servers.push(server);
    process.env.AI_API_URL = `${url}/v1`;
  };

  test('answers through the usual format', async () => {
    await use('good');
    assert.equal(isModelAvailable(), true);
    const reply = await createModel(['stand-in'])(messages, [{ type: 'function', function: { name: 'look_at', description: '', parameters: {} } }]);
    assert.equal(reply.toolCalls[0]?.function.name, 'look_at');
    assert.equal(reply.units, 0);
  });

  test('says when the free amount is used up', async () => {
    await use('used-up');
    await assert.rejects(createModel(['stand-in'])(messages, []), FreeUsageUsedUp);
  });

  test('knows every way in which Cloudflare says that nothing is left, and names a gateway and the price if one is set', async () => {
    const gateways: unknown[] = [], prices: unknown[] = [], codes = [2045, 3036, 4006];
    const { url, server } = await listen(createServer((request, response) => {
      gateways.push(request.headers['cf-aig-gateway-id']);
      prices.push(request.headers['cf-aig-custom-cost']);
      response.writeHead(429).end(JSON.stringify({ errors: [{ message: 'Nothing left', code: codes[gateways.length - 1] }] }));
    }));
    servers.push(server);
    process.env.AI_API_URL = `${url}/v1`;
    for (const code of codes) {
      if (code === 4006) process.env.CLOUDFLARE_GATEWAY = 'my-gateway';
      await assert.rejects(createModel(['one'])(messages, []), FreeUsageUsedUp, `code ${code}`);
    }
    assert.deepEqual(gateways, [undefined, undefined, 'my-gateway']);
    assert.deepEqual(prices.slice(0, 2), [undefined, undefined]);
    // The gateway does not know every model, so an unknown one counts as expensive.
    const price = JSON.parse(String(prices[2])) as Record<string, number>;
    assert.deepEqual([price.per_token_in, price.per_token_out].map((dollars) => (dollars! * 1e6).toFixed(2)), ['0.44', '1.32']);
  });

  test('gives the question to the second model if the first is slow', async () => {
    await use('good', 60);
    const reply = await createModel(['first', 'second'], 20)(messages, []);
    assert.ok(['first', 'second'].includes(reply.model));
    assert.match(String(errors.mock.calls[0]?.arguments[0]), /first takes long/);
  });
});

test('the whole server works with the real engine', async () => {
  const { createEngine } = await import('../src/engine');
  const engine = createEngine();
  try {
    await start({ engine });
    const events: CoachEvent[] = await readEvents(await post('/api/lessons', { ...lesson, plies: [23] })), end = events.at(-1)!;
    assert.ok(end.type === 'lesson');
    assert.equal(end.lesson.moments[0]?.facts.better.moves[0]?.san, 'Ne7+');
    assert.equal(end.lesson.moments[0]?.explanation.by, 'coach');
  } finally {
    engine.close();
  }
});
