import type { Color, Lesson, Line, LineMove, MomentFacts } from '../../../../api/src/contract';

// Small hand-made pieces of a lesson for the tests. The positions are not real, only the shape is.

export const move = (san: string, uci: string, color: Color, number = 14): LineMove => ({
  san,
  uci,
  color,
  text: `${san} in words.`,
  before: `before-${san} ${color === 'white' ? 'w' : 'b'} - - 0 ${number}`,
  after: `after ${san}`,
});

export function line(
  kind: Line['kind'],
  first: Color,
  moves: [san: string, uci: string][],
  more: Partial<Line> = {},
): Line {
  const colors: Color[] = first === 'white' ? ['white', 'black'] : ['black', 'white'];
  return {
    kind,
    moves: moves.map(([san, uci], index) => move(san, uci, colors[index % 2])),
    score: { cp: 0 },
    chance: 50,
    ideas: [],
    ...more,
  };
}

/** Black took a pawn with the queen on move 14 and lost the queen. Nf6 was better. */
export function facts(more: Partial<MomentFacts> = {}): MomentFacts {
  const played = line(
    'played',
    'black',
    [
      ['Qxb2', 'b6b2'],
      ['Rb1', 'a1b1'],
      ['Qa3', 'b2a3'],
    ],
    { chance: 18, material: 'White wins a queen for a rook.' },
  );
  return {
    ply: 28,
    mark: '??',
    chanceBefore: 62.4,
    chanceAfter: 17.6,
    move: {
      ply: 28,
      color: 'black',
      san: 'Qxb2',
      uci: 'b6b2',
      before: 'before-Qxb2 b - - 0 14',
      after: 'after Qxb2',
    },
    balance: 'Both sides have the same material.',
    played,
    better: line(
      'better',
      'black',
      [
        ['Nf6', 'g8f6'],
        ['O-O', 'e1g1'],
      ],
      { chance: 62 },
    ),
    dangers: [],
    ...more,
  };
}

export function lesson(moments: MomentFacts[], by: 'coach' | 'engine' = 'engine'): Lesson {
  return {
    id: by === 'coach' ? 'live' : 'local',
    createdAt: '2026-12-27T00:00:00.000Z',
    side: 'black',
    moments: moments.map((one) => ({
      facts: one,
      explanation: {
        ply: one.ply,
        title: `${by} title`,
        hint: `${by} hint`,
        problem: '',
        better: '',
        remember: '',
        tried: [],
        by,
      },
    })),
    summary: `${by} summary`,
    practice: `${by} practice`,
    steps: by === 'coach' ? ['Looked at the moments'] : [],
    removed: [],
    model: by === 'coach' ? 'a-model' : '',
  };
}
