import { cameraAt, project } from './camera';
import { drawPlan, middleOf, RING, spoke } from './drawing';

const numbers = (path: string) => path.match(/[\d.]+/g)!.map(Number);

describe('drawing on the board', () => {
  it('joins two circles from edge to edge', () => {
    const [x1, y1, x2, y2] = numbers(spoke({ x: 20, y: 50 }, { x: 60, y: 50 }));
    expect([x1, y1, x2, y2]).toEqual([20 + RING, 50, 60 - RING, 50]);
  });

  it('draws no line between circles that touch each other', () => {
    expect(spoke({ x: 20, y: 50 }, { x: 30, y: 50 })).toBe('');
  });

  it('leads a knight two squares ahead and one to the side, and every other piece straight on', () => {
    const corners = (from: string, to: string) => numbers(drawPlan(cameraAt(1), from, to).shaft);
    const { x, y } = project(cameraAt(1), middleOf('b3'));
    expect(corners('b1', 'c3')).toHaveLength(6);
    expect(corners('b1', 'c3').slice(2, 4)).toEqual([x, y].map((n) => Number(n.toFixed(2))));
    expect(corners('f1', 'b5')).toHaveLength(4);
    expect(corners('f3', 'c7')).toHaveLength(4);
  });
});
