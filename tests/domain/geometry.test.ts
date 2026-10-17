import { rectArea } from '../../src/domain/geometry';
import type { Rect } from '../../src/domain/types';

describe('rectArea', () => {
  it('computes the area of a unit rectangle', () => {
    const rect: Rect = { row: 0, col: 0, width: 1, height: 1 };
    expect(rectArea(rect)).toBe(1);
  });

  it('computes the area of a multi-cell rectangle', () => {
    const rect: Rect = { row: 2, col: 1, width: 4, height: 3 };
    expect(rectArea(rect)).toBe(12);
  });
});
