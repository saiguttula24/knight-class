import { isOnBody } from './bodies';
import { cameraAt, project } from './camera';
import { middleOf } from './drawing';

const camera = cameraAt(0);
/** The place in the picture where a point above a square appears */
const above = (square: string, height = 0) => project(camera, middleOf(square), height);

describe('isOnBody', () => {
  it('finds a piece from its foot to its head', () => {
    for (const height of [0, 0.5, 1.2, 1.9]) {
      expect(isOnBody(camera, 'k', middleOf('h8'), above('h8', height))).toBe(true);
    }
  });

  it('knows that a king covers the square behind it, and that a pawn does not', () => {
    expect(isOnBody(camera, 'k', middleOf('e1'), above('e2'))).toBe(true);
    expect(isOnBody(camera, 'p', middleOf('e2'), above('e3'))).toBe(false);
  });

  it('leaves the stone beside the neck of a queen to the board', () => {
    const { x, y, unit } = above('d1', 0.8);
    expect(isOnBody(camera, 'q', middleOf('d1'), { x, y })).toBe(true);
    expect(isOnBody(camera, 'q', middleOf('d1'), { x: x + 0.4 * unit, y })).toBe(false);
  });
});
