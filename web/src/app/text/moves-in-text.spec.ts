import type { Line, LineMove } from '../../../../api/src/contract';
import { drawParts, findMoves, numberOf, splitSan, type MoveInText } from './moves-in-text';

const move = (san: string, color: LineMove['color'] = 'white'): LineMove => ({
  san,
  uci: 'a1a2',
  color,
  text: `${san} in words.`,
  before: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 14',
  after: 'after ' + san,
});
const line = (kind: Line['kind'], ...sans: string[]): Line => ({
  kind,
  moves: sans.map((san, index) => move(san, index % 2 ? 'black' : 'white')),
  score: { cp: 0 },
  chance: 50,
  ideas: [],
});

const played = line('played', 'Qxb2', 'Rb1', 'Qa3', 'Nb5');
const better = line('better', 'Nf6', 'e5', 'dxe5', 'O-O');
const sansOf = (text: string, lines = [played, better]) =>
  findMoves(text, lines)
    .filter((part): part is MoveInText => typeof part !== 'string')
    .map((part) => part.move.san);

describe('moves in a text', () => {
  it('finds a move and keeps the words around it', () => {
    const parts = findMoves('After Qxb2 the queen is far away.', [played]);

    expect(parts[0]).toBe('After ');
    expect(parts[1]).toMatchObject({ line: played, index: 0 });
    expect(parts[2]).toBe(' the queen is far away.');
  });

  it('gives a text without moves back in one piece', () => {
    expect(findMoves('Count the defenders first.', [played])).toEqual([
      'Count the defenders first.',
    ]);
  });

  it('leaves a move alone that no line of the engine has', () => {
    expect(sansOf('Why not Bh6 at once?')).toEqual([]);
  });

  it('reads moves with check and mate signs, also when the line writes them differently', () => {
    expect(sansOf('White plays Rb1+ and then Nb5#.')).toEqual(['Rb1', 'Nb5']);
  });

  it('reads captures by pawns, pawn moves and castling', () => {
    expect(sansOf('Black plays Nf6, and after e5 comes dxe5 and then O-O.')).toEqual([
      'Nf6',
      'e5',
      'dxe5',
      'O-O',
    ]);
  });

  it('does not take a square for a move', () => {
    expect(sansOf('The pawn on e5 is attacked, and the knight goes to e5 anyway.')).toEqual([]);
  });

  it('does not look for moves inside words and numbers', () => {
    expect(sansOf('The file be5t known is e55 and Rb12.')).toEqual([]);
  });

  it('follows a line when the same move stands in two lines', () => {
    const tried = line('tried', 'Nf6', 'Rb1');
    const parts = findMoves('After Nf6 comes Rb1.', [played, tried]);

    expect(parts[1]).toMatchObject({ line: tried, index: 0 });
    expect(parts[3]).toMatchObject({ line: tried, index: 1 });
  });

  it('prefers the line that is given first', () => {
    const tried = line('tried', 'Nf6', 'Rb1');

    expect(findMoves('Nf6 is strong.', [better, tried])[0]).toMatchObject({ line: better });
    expect(findMoves('Nf6 is strong.', [tried, better])[0]).toMatchObject({ line: tried });
  });

  it('keeps the dot of a sentence out of the move', () => {
    expect(findMoves('Better is Nf6.', [better]).at(-1)).toBe('.');
  });
});

describe('drawing a text', () => {
  it('keeps the full stop after a move with the move, so no line starts with it', () => {
    const drawn = drawParts(findMoves('Better is Nf6. Then e5, and White is fine.', [better]));

    expect(drawn).toMatchObject([
      { text: 'Better is ' },
      { tail: '.' },
      { text: ' Then ' },
      { tail: ',' },
      { text: ' and White is fine.' },
    ]);
  });

  it('adds nothing to a move that words follow', () => {
    expect(drawParts(findMoves('Nf6 wins.', [better]))).toMatchObject([
      { tail: '' },
      { text: ' wins.' },
    ]);
  });
});

describe('figurine notation', () => {
  it('cuts the piece letter off', () => {
    expect(splitSan('Nxe5+')).toEqual({ piece: 'n', rest: 'xe5+' });
    expect(splitSan('Qh5#')).toEqual({ piece: 'q', rest: 'h5#' });
  });

  it('draws no figure for pawn moves and castling', () => {
    expect(splitSan('exd5')).toEqual({ rest: 'exd5' });
    expect(splitSan('e8=Q')).toEqual({ rest: 'e8=Q' });
    expect(splitSan('O-O-O')).toEqual({ rest: 'O-O-O' });
  });
});

describe('move numbers', () => {
  it('writes a dot for White and three dots for Black', () => {
    expect(numberOf(move('Nf3', 'white'))).toBe('14.');
    expect(numberOf(move('Nf6', 'black'))).toBe('14…');
  });
});
