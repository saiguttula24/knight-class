import { Injectable } from '@angular/core';
import type {
  CoachEvent,
  LessonRequest,
  QuestionRequest,
  Status,
} from '../../../../api/src/contract';
import { readEvents } from '../lesson/stream';

/** The agent reports every step. After so many milliseconds without one, the connection is dead. */
const SILENCE = 70_000;
const NO_ANSWER = 'The server cannot be reached right now. Please try again in a moment.';

@Injectable({ providedIn: 'root' })
export class Api {
  getStatus = () => this.get<Status>('/status');
  startLesson = (request: LessonRequest, signal: AbortSignal) =>
    this.stream('/lessons', request, signal);
  ask = (request: QuestionRequest, signal: AbortSignal) =>
    this.stream('/questions', request, signal);

  private async get<T>(path: string): Promise<T> {
    const response = await fetch(`/api${path}`);
    if (!response.ok) throw new Error(await readProblem(response));
    return response.json();
  }

  /** The answer arrives line by line while the agent is still working. */
  private async *stream(
    path: string,
    body: unknown,
    signal: AbortSignal,
  ): AsyncGenerator<CoachEvent> {
    const silence = new AbortController();
    const wait = () => setTimeout(() => silence.abort(), SILENCE);
    let timer = wait();
    try {
      const response = await fetch(`/api${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.any([signal, silence.signal]),
      });
      if (!response.ok || !response.body) throw new Error(await readProblem(response));
      for await (const event of readEvents<CoachEvent>(response.body)) {
        clearTimeout(timer);
        timer = wait();
        yield event;
      }
    } finally {
      clearTimeout(timer);
    }
  }
}

async function readProblem(response: Response): Promise<string> {
  const body = await response.json().catch(() => ({}));
  return typeof body.message === 'string' ? body.message : NO_ANSWER;
}
