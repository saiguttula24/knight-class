import type { Game } from '../../../../api/src/contract';
import { afterMove } from '../board/board-view';
import { inGame, inMoment } from './board-view';
import { facts, line, move } from './samples';
import { addTry, fresh, showAnswer, startCheck } from './steps';

describe('the board during a moment', () => {
  it('waits for the pupil in the position before the mistake, with the move of the game marked', () => {
    const view = inMoment(facts(), fresh());

    expect(view).toMatchObject({
      fen: 'before-Qxb2 b - - 0 14',
      movable: 'black',
      arrows: [{ from: 'b6', to: 'b2', kind: 'played' }],
      marks: [{ square: 'b2', sign: '??' }],
    });
    expect(view.label).toBe('Chess board. The position before 14… Qxb2. Black to move.');
  });

  it("shows the pupil's move while the engine looks at it, and nobody can move", () => {
    const view = inMoment(facts(), startCheck(fresh(), 'h7h6'), move('h6', 'h7h6', 'black'));

    expect(view).toMatchObject({ fen: 'after h6', lastMove: 'h7h6', movable: null, arrows: [] });
  });

  it('shows the answer of the opponent after a wrong try', () => {
    const tried = {
      uci: 'h7h6',
      verdict: 'wrong' as const,
      line: line('tried', 'black', [
        ['h6', 'h7h6'],
        ['Qxf7#', 'h5f7'],
        ['Kd8', 'e8d8'],
      ]),
    };

    expect(inMoment(facts(), addTry(fresh(), tried))).toMatchObject({
      fen: 'after Qxf7#',
      lastMove: 'h5f7',
      movable: null,
    });
  });

  it('shows the try itself if it ends the game', () => {
    const tried = {
      uci: 'h7h6',
      verdict: 'wrong' as const,
      line: line('tried', 'black', [['h6', 'h7h6']]),
    };

    expect(inMoment(facts(), addTry(fresh(), tried))).toMatchObject({
      fen: 'after h6',
      lastMove: 'h7h6',
    });
  });

  it('puts both moves side by side in the explanation', () => {
    const view = inMoment(facts(), showAnswer(fresh()));

    expect(view.movable).toBeNull();
    expect(view.arrows).toEqual([
      { from: 'b6', to: 'b2', kind: 'played' },
      { from: 'g8', to: 'f6', kind: 'better' },
    ]);
    expect(view.marks).toEqual([
      { square: 'b2', sign: '??' },
      { square: 'f6', sign: '!' },
    ]);
  });

  it('draws one sign if both moves go to the same square', () => {
    const same = facts({ better: line('better', 'black', [['Rxb2', 'b8b2']]) });

    expect(inMoment(same, showAnswer(fresh())).marks).toEqual([{ square: 'b2', sign: '!' }]);
  });
});

describe('the board while going through the game', () => {
  const game: Game = {
    moves: [
      {
        ply: 1,
        color: 'white',
        san: 'e4',
        uci: 'e2e4',
        before: 'start w - - 0 1',
        after: 'after e4',
      },
      { ply: 2, color: 'black', san: 'e5', uci: 'e7e5', before: 'after e4', after: 'after e5' },
    ],
  };

  it('starts with the position before the first move', () => {
    expect(inGame(game, 0)).toMatchObject({
      fen: 'start w - - 0 1',
      movable: null,
      label: 'Chess board. The starting position.',
    });
  });

  it('shows the position after a move with the move marked', () => {
    expect(inGame(game, 2)).toMatchObject({
      fen: 'after e5',
      lastMove: 'e7e5',
      label: 'Chess board. After 1… e5.',
    });
  });

  it('puts the sign on a move that is a moment of the lesson', () => {
    expect(inGame(game, 2, [facts({ ply: 2, mark: '?' })]).marks).toEqual([
      { square: 'e5', sign: '?' },
    ]);
    expect(inGame(game, 1, [facts({ ply: 2, mark: '?' })]).marks).toEqual([]);
  });

  it('describes a move of a line for screen readers', () => {
    expect(afterMove(move('Nf6', 'g8f6', 'black')).label).toBe('Chess board. Nf6 in words.');
  });
});
