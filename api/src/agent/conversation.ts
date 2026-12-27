import type { AskModel, ChatMessage, ToolCall, ToolDefinition } from './model';
import { readArguments, type Arguments } from './tools';

export interface Usage {
  calls: number;
  inputTokens: number;
  units: number;
}

/** Does something for the AI and returns what it should read */
export type Tool = (args: Arguments) => string | Promise<string>;

/** One conversation with the AI: it asks for tools, the code answers. */
export function createConversation(askModel: AskModel, instructions: string, task: string, signal?: AbortSignal) {
  const messages: ChatMessage[] = [{ role: 'system', content: instructions }, { role: 'user', content: task }];
  const usage: Usage = { calls: 0, inputTokens: 0, units: 0 };
  let model = '';

  /** One call to the AI. Runs the tools it asks for, also if it wrote their arguments as plain text. */
  async function ask(definitions: ToolDefinition[], tools: Record<string, Tool>): Promise<void> {
    signal?.throwIfAborted();
    const reply = await askModel(messages, definitions, signal);
    model = reply.model;
    usage.calls++;
    usage.inputTokens += reply.inputTokens;
    usage.units += reply.units;

    const calls = reply.toolCalls.length > 0 ? reply.toolCalls : readPlainCall(reply.content, definitions);
    messages.push({ role: 'assistant', content: calls.length > 0 ? '' : reply.content, ...(calls.length > 0 && { tool_calls: calls }) });
    for (const { id, function: { name, arguments: text } } of calls) {
      const args = readArguments(text), tool = Object.hasOwn(tools, name) ? tools[name] : undefined;
      const content = !tool ? `There is no tool called ${name} now.` : !args ? 'The arguments are not valid JSON. Write less and try again.' : await tool(args);
      messages.push({ role: 'tool', tool_call_id: id, content });
    }
    if (calls.length === 0) messages.push({ role: 'user', content: `Please use a tool: ${definitions.map((tool) => tool.function.name).join(' or ')}.` });
  }

  return { ask, usage, getModel: () => model };
}

/** Some models write the arguments into the text instead of calling the tool. The arguments tell which tool is meant. */
function readPlainCall(content: string, definitions: ToolDefinition[]): ToolCall[] {
  const json = content.slice(content.indexOf('{'), content.lastIndexOf('}') + 1), written = json ? readArguments(json) : undefined;
  if (!written) return [];
  // Either only the arguments or a whole call with a name
  const inner = written.arguments ?? written.parameters, args = typeof inner === 'object' && inner ? inner as Arguments : written;
  const meant = definitions.find((tool) => tool.function.name === written.name)
    ?? definitions.find((tool) => (tool.function.parameters as { required: string[] }).required.every((name) => name in args));
  return meant ? [{ id: 'call_text', type: 'function', function: { name: meant.function.name, arguments: JSON.stringify(args) } }] : [];
}
