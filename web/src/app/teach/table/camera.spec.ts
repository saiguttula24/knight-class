import type { Spot } from '../../board/geometry';
import { cameraAt, project, unproject } from './camera';

const [SOLID, ON_THE_WAY, FLAT] = [cameraAt(0), cameraAt(0.4), cameraAt(1)];

const rounded = ({ x, y }: Spot) => [Number(x.toFixed(2)), Number(y.toFixed(2))];

describe('camera', () => {
  it('sees every square in 3D where the picture of the board shows it', () => {
    // From the camera with which the picture was taken
    expect(rounded(project(SOLID, { x: 0.5, y: 7.5 }))).toEqual([13.57, 79.88]);
    expect(rounded(project(SOLID, { x: 7.5, y: 0.5 }))).toEqual([81.34, 24.6]);
    expect(rounded(project(SOLID, { x: 4.5, y: 1.5 }, 0.8))).toEqual([54.68, 26.77]);
  });

  it('sees the board from above without any perspective', () => {
    const corners = [
      { x: 0, y: 0 },
      { x: 8, y: 8 },
    ];
    expect(corners.map((corner) => rounded(project(FLAT, corner)))).toEqual([
      [8.18, 7.68],
      [91.82, 91.32],
    ]);
    expect(project(FLAT, { x: 1, y: 1 }, 2)).toEqual(project(FLAT, { x: 1, y: 1 }, 0));
  });

  it('shows near squares larger than far ones in 3D', () => {
    const near = project(SOLID, { x: 4, y: 7.5 }).unit;
    const far = project(SOLID, { x: 4, y: 0.5 }).unit;
    expect(near / far).toBeCloseTo(1.17, 1);
  });

  it('finds the point of the board below every place, also on the way between the views', () => {
    for (const camera of [SOLID, ON_THE_WAY, FLAT]) {
      for (const point of [
        { x: 0.2, y: 7.9 },
        { x: 4, y: 4 },
        { x: 7.7, y: 0.1 },
      ]) {
        const { x, y } = unproject(camera, project(camera, point));
        expect(x).toBeCloseTo(point.x, 6);
        expect(y).toBeCloseTo(point.y, 6);
      }
    }
  });
});
