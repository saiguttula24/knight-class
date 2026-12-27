import { Chess } from 'chess.js';
import { answerTo, type Mode } from '../../scripts/stand-in';
import type { AskModel, ChatMessage, ModelReply } from '../../src/agent/model';
import type { Evaluation } from '../../src/contract';
import type { Engine } from '../../src/engine';

export type ToolUse = [name: string, args: object];

const reply = (calls: ToolUse[], content = ''): ModelReply => ({
  content, model: 'pretend', inputTokens: 1000, units: 10,
  toolCalls: calls.map(([name, args], index) => ({ id: `call_${index}`, type: 'function', function: { name, arguments: JSON.stringify(args) } })),
});

export interface PretendModel {
  askModel: AskModel;
  /** The conversation at every call */
  seen: ChatMessage[][];
  /** The names of the tools it could use at every call */
  offered: string[][];
}

/** Answers with these replies, one after the other. A text stands for an answer without tools, an error for a failure. */
export function play(...replies: (ToolUse[] | string | Error)[]): PretendModel {
  const seen: ChatMessage[][] = [], offered: string[][] = [];
  const askModel: AskModel = async (messages, tools) => {
    seen.push(structuredClone(messages));
    offered.push(tools.map((tool) => tool.function.name));
    const next = replies[seen.length - 1];
    if (next instanceof Error) throw next;
    if (next === undefined) throw new Error('The model was asked more often than expected');
    return typeof next === 'string' ? reply([], next) : reply(next);
  };
  return { askModel, seen, offered };
}

/** The stand-in without a server */
export function playMode(mode: Mode): PretendModel {
  const seen: ChatMessage[][] = [], offered: string[][] = [];
  const askModel: AskModel = async (messages, tools) => {
    seen.push(structuredClone(messages));
    const names = tools.map((tool) => tool.function.name);
    offered.push(names);
    const { name, args } = answerTo(messages, names, mode);
    return mode === 'text' ? reply([], `Here it is: ${JSON.stringify(args)}`) : reply([[name, args]]);
  };
  return { askModel, seen, offered };
}

/** An engine that knows a few positions and takes whatever it can in all others */
export function pretendEngine(known: Record<string, Evaluation> = {}): Engine {
  return {
    async evaluate(fen, { signal }) {
      signal?.throwIfAborted();
      const [first] = new Chess(fen).moves({ verbose: true }).sort((a, b) => (b.captured ? 1 : 0) - (a.captured ? 1 : 0));
      return known[fen] ?? { score: { cp: 0 }, line: first ? [first.lan] : [], depth: 14 };
    },
    close() {},
  };
}
