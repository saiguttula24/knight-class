import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import type { Pattern } from '../contract';
import { aimOf, between, goOn, type Aim } from './aim';
import { stepOf } from './options';
import recorded from './recorded.json';
import { DISCOVERED, FORK, PIN } from './samples';
import { seePattern } from './sight';
import { chanceFrom, explain } from './words';

/** The line of the engine from which a plan was made, and the move of the pupil right before it */
interface Source {
  fen: string;
  line: string;
  cp: number;
  moved?: string;
}
/** What the opponent decided in games against simulated pupils */
interface Recorded {
  pattern: Pattern;
  fen: string;
  uci: string;
  isOffer?: boolean;
  plan?: Source;
  old?: Source;
  spared?: string;
}

interface Decision {
  fen: string;
  uci: string;
  aim?: Aim;
  old?: Aim;
  spared?: string;
  text: string;
}

function decide({ pattern, fen, uci, isOffer = false, plan, old, spared }: Recorded): Decision {
  const planFrom = ({ moved, line, cp, ...source }: Source): Aim => {
    const best = { line: line.split(' '), score: { cp }, depth: 7 };
    const sight = seePattern(source.fen, best, pattern)!;
    const first = moved ? { from: moved.slice(0, 2), to: moved.slice(2) } : undefined;
    return goOn(aimOf(sight, first), fen);
  };
  const [aim, before] = [plan && planFrom(plan), old && planFrom(old)];
  const freed = spared ? stepOf(fen, spared) : undefined;
  const { text } = explain({ step: stepOf(fen, uci), isOffer, aim, spared: freed }, before);
  return { fen, uci, aim, old: before, spared, text };
}
const DECISIONS = (recorded as Recorded[]).map(decide);

// ---------------------------------------------------------------- a second opinion

const PIECES: Record<string, PieceSymbol> = {
  pawn: 'p',
  knight: 'n',
  bishop: 'b',
  rook: 'r',
  queen: 'q',
  king: 'k',
};

/** The boards before and after a move, seen by another chess program than the one that wrote the sentences */
class Facts {
  readonly before: Chess;
  readonly after: Chess;
  readonly from: Square;
  readonly to: Square;

  constructor(readonly decision: Decision) {
    this.before = new Chess(decision.fen);
    this.after = new Chess(decision.fen);
    const { uci } = decision;
    const { from, to } = this.after.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci[4],
    });
    [this.from, this.to] = [from, to];
  }

  get aim(): Aim {
    return this.decision.aim!;
  }

  isMoved = (name: string): boolean => this.before.get(this.from)?.type === PIECES[name];

  isOn(board: Chess, color: Color, name: string, square: string): boolean {
    const piece = board.get(square as Square);
    return piece?.type === PIECES[name] && piece.color === color;
  }

  /** Where the pupil has such a piece, or needs one for the plan */
  squaresOf(name: string): string[] {
    const needed = /^First I need your (\w+) on (\w\d)/.exec(this.decision.text);
    const own = this.after.findPiece({ type: PIECES[name], color: 'w' });
    return needed?.[1] === name ? [...own, needed[2]] : own;
  }

  /** The piece that has moved attacks or protects this square, now and before */
  reaches = (square: string): boolean =>
    this.after.attackers(square as Square, 'b').includes(this.to);
  reached = (square: string): boolean =>
    this.before.attackers(square as Square, 'b').includes(this.from);

  /** A move of this piece to this square, by the opponent instead of its move, or by the pupil after it */
  instead = (name: string, square: string) =>
    this.before
      .moves({ verbose: true })
      .find(
        (move) =>
          move.piece === PIECES[name] && move.to === square && move.lan !== this.decision.uci,
      );
  answer = (name: string, square: string) =>
    this.after
      .moves({ verbose: true })
      .find((move) => move.piece === PIECES[name] && move.to === square);
}

type Check = (facts: Facts, ...words: string[]) => boolean;

/** Every sentence that the opponent can say, and how to find out whether it is true */
const SENTENCES: [RegExp, Check][] = [
  [
    /^My (\w+) takes your (\w+) on (\w\d)$/,
    (f, mine, yours, on) => f.isMoved(mine) && f.to === on && f.isOn(f.before, 'w', yours, on),
  ],
  [
    /^I castle, and my king leaves the middle$/,
    (f) => f.isMoved('king') && ['g8', 'c8'].includes(f.to),
  ],
  [/^My (\w+) gives check$/, (f, mine) => f.isMoved(mine) && f.after.inCheck()],
  [
    /^Your (\w+) gave check, so my king moves away$/,
    (f, yours) =>
      f.isMoved('king') &&
      f.before.inCheck() &&
      f.before.attackers(f.from, 'w').some((square) => f.isOn(f.before, 'w', yours, square)),
  ],
  [
    /^Your (\w+) attacked my (\w+), so it moves away$/,
    (f, yours, mine) =>
      f.isMoved(mine) &&
      f.before.attackers(f.from, 'w').some((square) => f.isOn(f.before, 'w', yours, square)),
  ],
  [
    /^My (\w+) attacks your (\w+) on (\w\d)$/,
    (f, mine, yours, on) =>
      f.isMoved(mine) && f.isOn(f.after, 'w', yours, on) && f.reaches(on) && !f.reached(on),
  ],
  [
    /^My (\w+) protects my (\w+) on (\w\d)$/,
    (f, mine, other, on) =>
      f.isMoved(mine) &&
      f.isOn(f.after, 'b', other, on) &&
      f.reaches(on) &&
      f.before.isAttacked(on as Square, 'w'),
  ],
  [
    /^My (\w+) comes into the game$/,
    (f, mine) => f.isMoved(mine) && f.from.endsWith('8') && !f.to.endsWith('8'),
  ],
  [
    /^My pawn goes to the center$/,
    (f) => f.isMoved('pawn') && ['d4', 'e4', 'd5', 'e5'].includes(f.to),
  ],
  [
    /^My rook goes to the (open|half-open) (\w)-file$/,
    (f, kind, file) => {
      const pawns = [2, 3, 4, 5, 6, 7]
        .flatMap((row) => f.after.get(`${file}${row}` as Square) ?? [])
        .filter(({ type }) => type === 'p');
      return (
        f.isMoved('rook') &&
        f.to.startsWith(file) &&
        pawns.every(({ color }) => color === 'w') &&
        (kind === 'open') === (pawns.length === 0)
      );
    },
  ],
  [
    /^My pawn keeps your (\w+) away from (\w\d)$/,
    (f, yours, from) => f.isMoved('pawn') && f.reaches(from) && !!f.answer(yours, from),
  ],
  [/^This is a normal move$/, () => true],
  [/^I see no plan yet$/, (f) => !f.decision.aim],
  [/^I have found a better plan$/, (f) => !!f.decision.old && !!f.decision.aim],
  [
    /^(Your|My) (\w+) is not on (\w\d), so my plan is gone$/,
    (f, whose, name, on) => !f.isOn(f.before, whose === 'Your' ? 'w' : 'b', name, on),
  ],
  [
    /^First I need your (\w+) on (\w\d)$/,
    (f, name, on) => !f.isOn(f.after, 'w', name, on) && f.squaresOf(name).length > 0,
  ],
  [
    /^I could have taken your (\w+) on (\w\d)$/,
    (f, yours, on) =>
      f.isOn(f.before, 'w', yours, on) &&
      f.isOn(f.after, 'w', yours, on) &&
      f.before.moves({ verbose: true }).some((move) => move.to === on),
  ],
  [
    /^I let it go, because the game should stay level$/,
    (f) => f.after.get(f.decision.spared?.slice(2, 4) as Square)?.color === 'w',
  ],

  [
    /^I (?:still )?want your (\w+) on (\w\d)$/,
    (f, piece, to) => f.aim.to === to && f.isOn(f.after, 'w', piece, f.aim.from),
  ],
  [
    /^I want your (\w+) on (\w\d), where it attacks (.+)$/,
    (f, piece, to) =>
      f.aim.to === to &&
      f.isOn(f.after, 'w', piece, f.aim.from) &&
      attacks(PIECES[piece], to, f.aim.targets),
  ],
  [
    /^I want you to take on (\w\d) with your (\w+)$/,
    (f, to, piece) => f.aim.to === to && f.isOn(f.after, 'w', piece, f.aim.from),
  ],
  [/^I still want you to take on (\w\d)$/, (f, to) => f.aim.to === to],
  [
    /^My (\w+) on (\w\d) cannot take back, because your (\w+) pins it to my king$/,
    (f, _, pinned, pinner) => {
      const [king] = f.after.findPiece({ type: 'k', color: 'b' });
      const isFree = between(pinned, king).every((square) => !f.after.get(square as Square));
      const isPinned = f.squaresOf(pinner).some((from) => between(from, king).includes(pinned));
      return isFree && isPinned && f.aim.targets.join() === `${pinned},${king}`;
    },
  ],
  [
    /^I (?:still )?want your (\w+) to leave (\w\d)$/,
    (f, piece, from) => !f.aim.next && f.aim.from === from && f.isOn(f.after, 'w', piece, from),
  ],
  [
    /^I (?:still )?want your (\w+) to go to (\w\d) and to leave it again$/,
    (f, piece, via) => f.aim.next?.from === via && f.isOn(f.after, 'w', piece, f.aim.from),
  ],
  [
    /^Then your (\w+) behind it attacks my (\w+) on (\w\d)$/,
    (f, slider, _, on) => {
      const { from } = f.aim.next ?? f.aim;
      return (
        f.aim.targets[0] === on &&
        f.squaresOf(slider).some((square) => between(square, on).includes(from))
      );
    },
  ],

  [
    /^So my (\w+) goes to (\w\d), where your (\w+) could attack it$/,
    (f, mine, to) => f.isMoved(mine) && f.to === to && f.aim.targets.includes(to),
  ],
  [
    /^So my (\w+) leaves (\w\d) and opens the way$/,
    (f, mine, from) => {
      const stops = [f.aim.from, f.aim.next?.from ?? f.aim.to, f.aim.to, ...f.aim.targets];
      const isOnTheWay = stops.some((one) => stops.some((two) => between(one, two).includes(from)));
      return f.isMoved(mine) && f.from === from && isOnTheWay;
    },
  ],
  [
    /^So my (\w+) no longer guards (\w\d)$/,
    (f, mine, on) => f.isMoved(mine) && f.aim.to === on && f.reached(on) && !f.reaches(on),
  ],
  [
    /^My (\w+) could take it on (\w\d), but I leave it there$/,
    (f, mine, on) => f.aim.from === on && !!f.instead(mine, on),
  ],
  [
    /^I could chase it away with a pawn to (\w\d), but I leave it there$/,
    (f, to) => {
      const push = f.instead('pawn', to);
      return (
        !!push && new Chess(push.after).attackers(f.aim.from as Square, 'b').includes(to as Square)
      );
    },
  ],

  [
    /^(?:But now|Now) your (\w+) can go to (\w\d) and attack (.+)$/,
    (f, piece, to) => !!f.answer(piece, to) && attacks(PIECES[piece], to, f.aim.targets),
  ],
  [
    /^(?:But now|Now) your (\w+) can take my (\w+) on (\w\d) and attack (.+)$/,
    (f, piece, mine, to) =>
      !!f.answer(piece, to) &&
      f.isOn(f.after, 'b', mine, to) &&
      attacks(PIECES[piece], to, f.aim.targets),
  ],
  [
    /^(?:But now|Now) your (\w+) can take my (\w+) on (\w\d), and my (\w+) on (\w\d) cannot take back$/,
    (f, piece, mine, on, stuck, from) => {
      const taking = f.answer(piece, on);
      const answers = taking ? new Chess(taking.after).moves({ verbose: true }) : [];
      return (
        !!taking &&
        f.isOn(f.after, 'b', mine, on) &&
        f.isOn(f.after, 'b', stuck, from) &&
        !answers.some((move) => move.from === from && move.to === on)
      );
    },
  ],
  [
    /^(?:But now|Now) your (\w+) can leave (\w\d), and your (\w+) behind it attacks my (\w+) on (\w\d)$/,
    (f, piece, from, slider, mine, on) => {
      const behind = f.after.findPiece({ type: PIECES[slider], color: 'w' });
      return (
        f.isOn(f.after, 'w', piece, from) &&
        f.isOn(f.after, 'b', mine, on) &&
        behind.some((square) => between(square, on).includes(from))
      );
    },
  ],
];

/** On an empty board, the piece reaches every target from this square. */
function attacks(type: PieceSymbol, from: string, targets: string[]): boolean {
  const empty = new Chess('8/8/8/8/8/8/8/8 w - - 0 1', { skipValidation: true });
  empty.put({ type, color: 'w' }, from as Square);
  return (
    targets.length > 1 &&
    targets.every((target) => empty.attackers(target as Square, 'w').length > 0)
  );
}

const sentencesOf = (text: string): string[] =>
  text
    .split('.')
    .map((one) => one.trim())
    .filter(Boolean);

function lies(decision: Decision): string[] {
  const facts = new Facts(decision);
  return sentencesOf(decision.text).filter((sentence) => {
    const [pattern, check] = SENTENCES.find(([one]) => one.test(sentence)) ?? [];
    return !pattern || !check || !check(facts, ...pattern.exec(sentence)!.slice(1));
  });
}

describe('the thoughts of the opponent', () => {
  it('are true, sentence by sentence', () => {
    expect(DECISIONS.length).toBeGreaterThan(50);
    const found = DECISIONS.flatMap((one) =>
      lies(one).map((lie) => `${one.fen} ${one.uci}: ${lie}`),
    );
    expect(found).toEqual([]);
  });

  it('are short', () => {
    for (const { text } of DECISIONS) expect(sentencesOf(text).length, text).toBeLessThanOrEqual(3);
  });
});

describe('a knight on d5 that wants to go to c7', () => {
  it.each([
    [
      'r3kb1r/pp2pppp/4b3/3N4/8/8/PPPP1PPP/R1B1KB1R b KQkq - 0 8',
      'My bishop could take it on d5, but I leave it there.',
    ],
    [
      'r3kb1r/pp2pppp/8/3N4/8/8/PPPP1PPP/R1B1KB1R b KQkq - 0 8',
      'I could chase it away with a pawn to e6, but I leave it there.',
    ],
  ])('stays, and the opponent says so (%s)', (fen, sentence) => {
    const step = stepOf(fen, 'g7g6');
    const best = { line: ['d5c7', 'e8d7', 'c7a8', 'f8d6'], score: { cp: 500 }, depth: 7 };
    const aim = aimOf(seePattern(step.move.after, best, 'fork')!);
    const { text } = explain({ step, aim, isOffer: false }, aim);
    expect(text).toBe(`I still want your knight on c7. ${sentence}`);
    expect(lies({ fen, uci: 'g7g6', aim, old: aim, text })).toEqual([]);
  });
});

describe('the words for a chance', () => {
  const chance = (pattern: Pattern, { fen, best }: typeof FORK) =>
    chanceFrom(fen, { ...seePattern(fen, best, pattern)!, uci: best.line[0], score: 0 });

  it.each([
    ['fork', FORK, 'pawn on d4', 'd5'],
    ['pin', PIN, 'bishop on c1', 'h6'],
    ['discovered-attack', DISCOVERED, 'pawn on e4', 'e5'],
  ] as const)(
    'give two hints that do not give the move away (%s)',
    (pattern, sample, piece, target) => {
      const [first, second] = chance(pattern, sample).hints;
      expect(first).not.toMatch(/[a-h][1-8]/);
      expect(second).toContain(`your ${piece}`);
      expect(second).not.toContain(target);
    },
  );

  it('say what it wins', () => {
    expect(chance('fork', FORK).prize).toBe('It wins a knight for a pawn.');
    expect(chance('pin', PIN).prize).toBe('It wins a pawn.');
  });
});
