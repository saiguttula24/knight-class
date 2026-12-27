import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import type { CoachEvent, Color, Game, MomentFacts } from './contract';
import { teach } from './agent/lesson';
import { createModel, FreeUsageUsedUp, isModelAvailable, type AskModel } from './agent/model';
import { answerQuestion, LONGEST_QUESTION } from './agent/question';
import { getLoss, studyMove } from './agent/study';
import { plural } from './agent/text';
import { fromMoves, GameError } from './chess';
import { createEngine, type Engine } from './engine';
import { getStudiedPositions } from './recorded';
import { createLimits, PER_DAY, type Kind } from './store/limits';
import { createMemoryStore } from './store/memory-store';
import { createMongoStore } from './store/mongo-store';
import type { Store } from './store/store';

/** The host stops a request after two minutes. Until then the visitor should have an answer. */
const LONGEST_RUN = 100 * 1000;
const MOST_PLIES = 300;
const MOST_MOMENTS = 3;
/** In points of the chance to win. The engine of the browser may see a move a bit differently, but this is no mistake. */
const NO_MISTAKE = 4;

/** Everything the API needs from the rest of the project. Tests bring their own. */
export interface Services {
  engine: Engine;
  store: Store;
  isModelAvailable: () => boolean;
  /** A new one for every lesson and every question */
  createModel: () => AskModel;
  now: () => Date;
}

/** An answer other than success. The message is written for the visitor. */
class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

/** Visitors are told apart by their address. Vercel sets this header itself, so nobody can pretend to be somebody else. */
function getAddress(req: Request): string {
  const forwarded = String(req.headers['x-forwarded-for'] ?? '').split(',')[0]?.trim();
  return forwarded || req.ip || 'unknown';
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** The game and the side that somebody sends. Replaying the moves makes sure that all of them are legal. */
function readGameOf(body: unknown): { game: Game; side: Color; sent: Record<string, unknown> } {
  const sent = isObject(body) ? body : {}, { moves, side } = sent;
  if (!Array.isArray(moves) || !moves.every((move) => typeof move === 'string' && move.length <= 5)) throw new HttpError(400, 'Send the game as a list of moves like "e2e4".');
  if (moves.length > MOST_PLIES) throw new HttpError(400, `This game is too long. Up to ${MOST_PLIES / 2} moves for each side work here.`);
  if (side !== 'white' && side !== 'black') throw new HttpError(400, 'The side has to be "white" or "black".');
  try {
    return { game: fromMoves(moves), side, sent };
  } catch (error) {
    throw error instanceof GameError ? new HttpError(400, error.message) : error;
  }
}

/** Moves of this side in this game, by their number of half-moves */
function readPlies(plies: unknown, { moves }: Game, side: Color): number[] {
  if (!Array.isArray(plies) || plies.length === 0 || plies.length > MOST_MOMENTS) throw new HttpError(400, `Choose one to ${MOST_MOMENTS} moves for a lesson.`);
  if (!plies.every((ply) => Number.isInteger(ply) && moves[ply - 1]?.color === side)) throw new HttpError(400, `These are not moves of ${side === 'white' ? 'White' : 'Black'} in this game.`);
  return [...new Set(plies as number[])].sort((a, b) => a - b);
}

function readQuestion(question: unknown): string {
  const text = typeof question === 'string' ? question.trim() : '';
  if (!text) throw new HttpError(400, 'Write a question first.');
  if (text.length > LONGEST_QUESTION) throw new HttpError(400, `A question can have up to ${LONGEST_QUESTION} characters. Please make it shorter.`);
  return text;
}

const NAMES: Record<Kind, { one: string; failed: string }> = {
  lessons: { one: 'lesson', failed: 'The AI could not finish this lesson.' },
  questions: { one: 'question', failed: 'The AI could not answer this question.' },
};

export function createApp(services: Services): Express {
  const { engine, store, now } = services;
  const limits = createLimits(store, now);
  const app = express();
  app.disable('x-powered-by');
  // 300 moves of 5 letters are less than 3 KB
  app.use(express.json({ limit: '10kb' }));

  interface Run {
    askModel: AskModel;
    send: (event: CoachEvent) => void;
    onStep: (text: string) => void;
    signal: AbortSignal;
    left: number;
  }

  /** Answers with one JSON object per line (see CoachEvent), so the visitor can follow the agent. Counts, limits and failures are the same for lessons and questions. */
  async function answerWithEvents(req: Request, res: Response, kind: Kind, work: (run: Run) => Promise<void>): Promise<void> {
    if (!services.isModelAvailable()) throw new HttpError(503, 'The AI coach is not set up on this server.');
    const address = getAddress(req);
    res.status(200).set({ 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    // Whoever closes the page does not use up more of the free amount.
    const stop = new AbortController();
    res.on('close', () => stop.abort());
    const send = (event: CoachEvent) => {
      if (!stop.signal.aborted) res.write(`${JSON.stringify(event)}\n`);
    };

    // Counted after every reply and not at the end, so the units of a run that fails or is left are not lost.
    const model = services.createModel();
    const askModel: AskModel = async (messages, tools, signal) => {
      const reply = await model(messages, tools, signal);
      await limits.addUnits(reply.units).catch((error) => console.error('Error counting the units:', error));
      return reply;
    };

    let isCounted = false;
    try {
      if (await limits.isUsedUp()) throw new FreeUsageUsedUp('The share of this project is used up for today');
      const left = await limits.take(kind, address);
      if (left === undefined) {
        send({ type: 'limit', text: `You have used your ${PER_DAY[kind]} ${kind} for today. You can ask for new ones tomorrow.` });
        return;
      }
      isCounted = true;
      await work({ askModel, send, onStep: (text) => send({ type: 'step', text }), signal: AbortSignal.any([stop.signal, AbortSignal.timeout(LONGEST_RUN)]), left });
    } catch (error) {
      // Leaving is not a failure, so that run stays counted.
      if (stop.signal.aborted) return;
      // Without a mistake there is no lesson, but the engine had to work. For free, somebody could keep it busy all day.
      const isOurFault = !(error instanceof HttpError);
      if (isCounted && isOurFault) await limits.giveBack(kind, address).catch(() => {});
      if (error instanceof FreeUsageUsedUp) {
        await limits.setUsedUp().catch(() => {});
        send({ type: 'used-up', text: 'The free amount of AI for today is used up. It starts again at midnight UTC.' });
      } else if (error instanceof HttpError) {
        send({ type: 'error', text: error.message });
      } else {
        console.error(`Error with a ${NAMES[kind].one}:`, error);
        send({ type: 'error', text: `${NAMES[kind].failed} It does not count towards your limit, so please try again in a moment.` });
      }
    } finally {
      res.end();
    }
  }

  app.get('/api/status', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      const [isUsedUp, left] = await Promise.all([limits.isUsedUp(), limits.getLeft(getAddress(req))]);
      res.json({ available: services.isModelAvailable() && !isUsedUp, left });
    } catch (error) {
      // Nobody can count without the store, so the page explains without the AI.
      console.error('Error reading the limits:', error);
      res.json({ available: false, left: { lessons: 0, questions: 0 } });
    }
  });

  app.post('/api/lessons', async (req, res) => {
    const { game, side, sent } = readGameOf(req.body), plies = readPlies(sent.plies, game, side);
    await answerWithEvents(req, res, 'lessons', async ({ askModel, send, onStep, signal, left }) => {
      onStep(`Asking the engine about ${plural(plies.length, 'moment')}`);
      const studied: MomentFacts[] = [];
      for (const ply of plies) {
        const facts = await studyMove(game, ply, engine, signal);
        if (facts && getLoss(facts) >= NO_MISTAKE) studied.push(facts);
      }
      if (studied.length === 0) throw new HttpError(400, 'The engine sees no mistake in these moves, so there is nothing to explain.');
      send({ type: 'facts', moments: studied });

      const { lesson, usage } = await teach({ game, side, facts: studied, engine, askModel, onStep, signal });
      console.log(`Lesson: ${usage.calls} calls, ${usage.inputTokens} input tokens, ${Math.round(usage.units)} units, ${lesson.removed.length} sentences removed`);
      send({ type: 'lesson', lesson, left });
    });
  });

  app.post('/api/questions', async (req, res) => {
    const { game, side, sent } = readGameOf(req.body), [ply] = readPlies([sent.ply], game, side), question = readQuestion(sent.question);
    await answerWithEvents(req, res, 'questions', async ({ askModel, send, onStep, signal, left }) => {
      const facts = (await studyMove(game, ply!, engine, signal))!;
      const { answer, usage } = await answerQuestion({ game, side, facts, question, engine, askModel, onStep, signal });
      console.log(`Question: ${usage.calls} calls, ${usage.inputTokens} input tokens, ${Math.round(usage.units)} units`);
      send({ type: 'answer', answer, left });
    });
  });

  app.use((_req, res) => void res.status(404).json({ message: 'This address does not exist.' }));

  app.use((error: { status?: number; type?: string; message?: string }, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) return next(error);
    const status = error.status ?? 500;
    if (status >= 500 && !(error instanceof HttpError)) console.error(`Error answering ${req.method} ${req.path}:`, error);
    const message = error instanceof HttpError ? error.message
      : error.type === 'entity.too.large' ? 'This is too much for one game.'
        : error.type === 'entity.parse.failed' ? 'The request does not contain valid JSON.'
          : status < 500 ? 'The request is not valid.' : 'Something went wrong. Please try again in a moment.';
    res.status(status).json({ message });
  });

  return app;
}

// Vercel starts the app from this file. The engine and the database wait for the first request that needs them.
export default createApp({
  engine: createEngine({ known: getStudiedPositions }), isModelAvailable, createModel, now: () => new Date(),
  store: process.env.MONGODB_URI ? createMongoStore(process.env.MONGODB_URI) : createMemoryStore(),
});
