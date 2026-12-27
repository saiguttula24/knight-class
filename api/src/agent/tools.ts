import type { ToolDefinition } from './model';

// What the AI can do. Everything here is short, because it is sent again with every call, and a small model gets lost in long texts.

const define = (name: string, description: string, properties: object, required = Object.keys(properties)): ToolDefinition => ({
  type: 'function', function: { name, description, parameters: { type: 'object', properties, required } },
});
const words = (description: string) => ({ type: 'string', description });

const MOMENT = { type: 'integer', description: 'Number of the moment, 1 to 3' };
const MOVES = words('One move like "Nxe5", or several after each other like "Nxe5 Qxe5"');

export const LOOK_AT = define('look_at', 'Get what the engine found out about moments of the game.', {
  moments: { type: 'array', items: { type: 'integer' }, description: 'Numbers of the moments, for example [1, 2, 3]' },
});

export const TRY_MOVE = define('try_move', 'Ask the engine what happens if other moves are played. The pupil sees them next to your text.', {
  tries: { type: 'array', items: { type: 'object', properties: { moment: MOMENT, move: MOVES }, required: ['moment', 'move'] }, description: 'One or two for each moment' },
});

/** The texts about one moment, and what the AI is told about each */
export const PARTS = {
  hint: 'One question about the board before the move, on the subject of ASK ABOUT. Names neither the better move nor its square.',
  problem: '2 or 3 short sentences: what MISTAKE says, in your words',
  better: '2 or 3 short sentences: the better move, and the reason that REASON gives, in your words',
} as const;
export type Part = keyof typeof PARTS;
export const PART_NAMES = Object.keys(PARTS) as Part[];

export const WRITE_LESSON = define('write_lesson', 'Hand in the lesson.', {
  moments: {
    type: 'array',
    items: { type: 'object', properties: { moment: MOMENT, ...Object.fromEntries(PART_NAMES.map((name) => [name, words(PARTS[name])])) }, required: ['moment'] },
  },
});

export const LOOK_AT_MOVE = define('look_at', 'Get what the engine found out about another move of this game.', { move: words('Number and side, for example "20 White"') });

export const TRY_ANSWER = define('try_move', 'Ask the engine what happens if a move is played here.', { move: MOVES });

export const ANSWER = define('answer', 'Answer the pupil.', {
  about_this_game: { type: 'boolean', description: 'false if the question is about anything else' },
  text: words('1 to 3 short sentences'),
});

// ----------------------------------------------------------- What the AI sends

export type Arguments = Record<string, unknown>;
const isObject = (value: unknown): value is Arguments => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Small models sometimes wrap JSON into text once more. */
function parse(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

export function readArguments(text: string): Arguments | undefined {
  const value = parse(parse(text.trim() || '{}'));
  return isObject(value) ? value : undefined;
}

const readList = (value: unknown): unknown[] => {
  const parsed = parse(value);
  return Array.isArray(parsed) ? parsed.map(parse) : parsed === undefined || parsed === null ? [] : [parsed];
};
const readText = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
/** 2 and "2" and "moment 2" */
export const readNumber = (value: unknown) => Number(/\d+/.exec(String(value ?? ''))?.[0]);
export const readNumbers = ({ moments, moment }: Arguments) => readList(moments ?? moment).map(readNumber).filter(Number.isInteger);
export const readMoveText = ({ move, moves }: Arguments) => readList(move ?? moves).map(readText).join(' ').trim();
/** Also a single one that is not in a list */
export const readTries = (args: Arguments) => (args.tries === undefined ? [args] : readList(args.tries).filter(isObject))
  .map((wanted) => ({ moment: readNumber(wanted.moment), move: readMoveText(wanted) })).filter(({ move }) => move);

/** What the AI wrote. Parts that it left out are missing. */
export interface LessonDraft {
  moments: ({ moment: number } & Partial<Record<Part, string>>)[];
}

export function readLesson({ moments }: Arguments): LessonDraft {
  return {
    // Whoever forgets the number means the first, the second and the third.
    moments: readList(moments).filter(isObject).map((written, index) => ({
      moment: readNumber(written.moment) || index + 1,
      ...Object.fromEntries(PART_NAMES.map((name) => [name, readText(written[name])]).filter(([, text]) => text)),
    })),
  };
}

export const readAnswer = ({ text, about_this_game: isAbout }: Arguments) => ({ text: readText(text), isAboutGame: isAbout !== false && isAbout !== 'false' });
