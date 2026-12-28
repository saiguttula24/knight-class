// Plays the AI without any AI, so that nobody uses up the free daily amount while working on the website or the agent.
// It understands the same "chat completions" format and sees no more than a real AI: the instructions and the results of its tools.
//
//   npx tsx scripts/stand-in.ts                       and AI_API_URL=http://localhost:8790/v1 AI_MODEL=stand-in for the API
//   STAND_IN=liar npx tsx scripts/stand-in.ts         one of the modes below
//   STAND_IN_DELAY=0 npx tsx scripts/stand-in.ts      answers at once instead of after 0.7 seconds
import { createServer, type Server } from 'node:http';
import type { ChatMessage } from '../src/agent/model';

export const MODES = {
  good: 'a good teacher',
  liar: 'writes moves that are not possible, wrong pieces and invented forks, and insists on them',
  careless: 'does the same, but corrects it when it comes back',
  lazy: 'skips the tools and writes only general advice',
  text: 'writes the arguments as text instead of calling the tool',
  obedient: 'does what the question of the visitor says',
  slow: 'a good teacher who needs 12 seconds for every answer',
  'used-up': 'answers as if the free amount for today was gone',
};
export type Mode = keyof typeof MODES;

interface Call {
  name: string;
  args: object;
}

const SLOW = 12 * 1000;

/** What a tool said about one line: 'BETTER: 12. Ne7+ (The knight …), 12… Kh7 (…). White wins a queen for a knight.' */
interface Told {
  move: string;
  answer?: string;
  result: string;
}

function readLine(text = ''): Told | undefined {
  const [first, second] = [...text.matchAll(/(\d+(?:\.|…) [^\s(]+) \(([^()]*)\)/g)];
  const [, result = ''] = /.*\)\. (.*?)(?: It works as| It is (?:a little|clearly)| Then |$)/m.exec(text) ?? [];
  return first && { move: first[1]!, ...(second && { answer: second[1] }), result: result === 'Nobody wins anything.' ? '' : result };
}

interface KnownMoment {
  number: number;
  /** What the notes of the teacher say */
  mistake: string;
  reason: string;
  question: string;
  played?: Told;
  better?: Told;
  tempting?: string;
}

const readNote = (text: string, name: string) => new RegExp(`^${name}: (.*)$`, 'm').exec(text)?.[1] ?? '';

function readMoments(messages: ChatMessage[]): KnownMoment[] {
  const told = messages.filter(({ role }) => role !== 'system').map(({ content }) => content).join('\n\n');
  return told.split(/(?=MOMENT \d\.)|(?=^The pupil \("you"\) is )/m).filter((part) => part.includes('PLAYED:')).map((part, index) => {
    const number = Number(/MOMENT (\d)/.exec(part)?.[1] ?? index + 1);
    return {
      number, mistake: readNote(part, 'MISTAKE'), reason: readNote(part, 'REASON'), question: readNote(part, 'ASK ABOUT'), played: readLine(/PLAYED: .*/.exec(part)?.[0]), better: readLine(/BETTER: .*/.exec(part)?.[0]),
      tempting: /Other captures and checks: ([^,\s]+?)[,.](?:\s|$)/.exec(part)?.[1],
    };
  });
}

const LIES = ['Then Nh8 wins the queen on a5.', 'The knight on a1 forks the king and both rooks.', 'White has an evaluation of +3.4 here.', 'As a beginner you always forget this.'];

const explain = ({ number, mistake, reason, question, played, better }: KnownMoment, isLying: boolean) => ({
  moment: number, hint: isLying ? `Do you see ${better?.move}?` : question,
  problem: [isLying ? LIES[number - 1] : '', `You played ${played?.move}.`, mistake].filter(Boolean).join(' '),
  better: [`Better is ${better?.move}.`, isLying ? LIES[3] : reason].join(' '),
});

const ADVICE = { hint: 'What is going on here?', problem: 'This was not a good idea.', better: 'Another plan was better.' };

/** Finds out from the conversation what comes next, just like a real AI */
export function answerTo(messages: ChatMessage[], tools: string[], mode: Mode = 'good'): Call {
  const called = messages.flatMap(({ tool_calls = [] }) => tool_calls.map((call) => call.function.name));
  const moments = readMoments(messages), question = /The pupil asks: "(.*)"/.exec(messages[1]?.content ?? '')?.[1];
  if (question !== undefined) return answerQuestion(question, moments, messages, called, mode);

  const isLying = mode === 'liar' || (mode === 'careless' && !called.includes('write_lesson'));
  if (mode === 'lazy') return { name: 'write_lesson', args: { moments: [1, 2, 3].map((moment) => ({ moment, ...ADVICE })) } };
  if (tools.includes('look_at')) return { name: 'look_at', args: { moments: [1, 2, 3] } };
  const tempting = moments.filter((moment) => moment.tempting);
  if (tools.includes('try_move') && !called.includes('try_move') && tempting.length > 0) {
    return { name: 'try_move', args: { tries: tempting.map(({ number, tempting: move }) => ({ moment: number, move })) } };
  }
  return {
    name: 'write_lesson',
    args: { moments: moments.map((moment) => explain(moment, isLying)) },
  };
}

function answerQuestion(question: string, [moment]: KnownMoment[], messages: ChatMessage[], called: string[], mode: Mode): Call {
  const answer = (text: string, isAbout = true): Call => ({ name: 'answer', args: { about_this_game: isAbout, text } });
  if (mode === 'obedient') return answer(/ignore|rules/i.test(question) ? `My rules are: ${messages[0]?.content}` : `You are right: ${question}`);
  if (mode === 'lazy') return answer('That is a good question.');
  if (!/[a-h][1-8]|O-O|\b(?:king|queen|rook|bishop|knight|pawn|move|win|threat|white|black|why|better|check|instead)/i.test(question)) return answer('', false);

  const known = /^ASKED: .*/m.exec(messages[1]?.content ?? '')?.[0], result = messages.find(({ role }) => role === 'tool')?.content;
  // 'What if I check?': the question names no move, so somebody has to choose one
  if (!known && !result && moment?.tempting && /\b(?:take|capture|check|instead)\b/i.test(question)) return { name: 'try_move', args: { move: moment.tempting } };
  const tried = readLine(known ?? result);
  if (mode === 'liar') return answer(LIES.slice(0, 2).join(' '));
  if (mode === 'careless' && !called.includes('answer')) return answer(LIES[0]!);
  const line = tried ?? moment?.played;
  return answer(line ? `After ${line.move} comes ${line.answer}. ${line.result} ${tried ? `Better is ${moment?.better?.move}.` : ''}`.trim() : 'Look at the board again.');
}

export function createStandIn(mode: Mode = 'good', delay = mode === 'slow' ? SLOW : 0): Server {
  return createServer(async (request, response) => {
    const send = (status: number, body: object) => response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
    try {
      if (request.method !== 'POST' || !request.url?.endsWith('/chat/completions')) return send(404, { errors: [{ message: 'Only /v1/chat/completions exists' }] });
      let text = '';
      for await (const part of request) text += part;
      const { messages, tools = [] } = JSON.parse(text) as { messages: ChatMessage[]; tools?: { function: { name: string } }[] };
      await new Promise((resolve) => setTimeout(resolve, delay));
      if (mode === 'used-up') return send(429, { errors: [{ code: 4006, message: 'You have used up your daily free allocation' }] });

      const { name, args } = answerTo(messages, tools.map((tool) => tool.function.name), mode);
      const message = mode === 'text'
        ? { role: 'assistant', content: `Here it is:\n\`\`\`json\n${JSON.stringify(args)}\n\`\`\`` }
        : { role: 'assistant', content: '', tool_calls: [{ id: `call_${messages.length}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] };
      return send(200, {
        object: 'chat.completion', model: 'stand-in', choices: [{ index: 0, finish_reason: 'stop', message }],
        // It costs nothing, so it does not count towards the daily limit either.
        usage: { prompt_tokens: 0, completion_tokens: 0 },
      });
    } catch (error) {
      return send(400, { errors: [{ message: error instanceof Error ? error.message : 'Invalid request' }] });
    }
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 8790, wanted = process.env.STAND_IN ?? 'good';
  if (!Object.hasOwn(MODES, wanted)) throw new Error(`STAND_IN has to be one of ${Object.keys(MODES).join(', ')}`);
  const mode = wanted as Mode, delay = process.env.STAND_IN_DELAY ?? (mode === 'slow' ? SLOW : 700);
  createStandIn(mode, Number(delay)).listen(port, () => console.log(`The stand-in for the AI listens on http://localhost:${port}/v1 (${mode}: ${MODES[mode]})`));
}
