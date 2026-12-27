import { readGame } from '../../../../api/src/chess';
import { examples, firstExample, loadExample } from './examples';

describe('the example games', () => {
  it('have the first game of the list on the start page', () => {
    expect(firstExample.id).toBe(examples[0].id);
  });

  it('have a saved lesson for every game of the list', async () => {
    for (const { id } of examples) {
      const example = await loadExample(id);

      expect(example?.lesson.moments.length, id).toBeGreaterThan(0);
      expect(example?.evaluations.length, id).toBe(readGame(example!.pgn).moves.length + 1);
    }
  });

  it('keep every saved moment on a move of the side that the lesson is for', async () => {
    for (const { id } of examples) {
      const example = (await loadExample(id))!;
      const game = readGame(example.pgn);

      for (const { facts } of example.lesson.moments) expect(game.moves[facts.ply - 1].color, `${id} ${facts.ply}`).toBe(example.side);
    }
  });

  it('know no game for an address that is not in the list', async () => {
    expect(await loadExample('no-such-game')).toBeUndefined();
    expect(await loadExample('constructor')).toBeUndefined();
  });
});
