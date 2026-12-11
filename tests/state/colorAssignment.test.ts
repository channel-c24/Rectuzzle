import { PALETTE_SIZE, rectPalette } from '../../src/palette';
import { pickColorIndex } from '../../src/state/colorAssignment';

describe('pickColorIndex', () => {
  it('returns the first color when nothing is placed', () => {
    expect(pickColorIndex([], [], 12)).toBe(0);
  });

  it('prefers the lowest palette color that is globally unused', () => {
    expect(pickColorIndex([0], [], 12)).toBe(1);
    expect(pickColorIndex([0, 1, 2], [], 12)).toBe(3);
    expect(pickColorIndex([0, 0, 1], [0], 12)).toBe(2);
  });

  it('prefers an unused global color even when adjacent colors are free', () => {
    expect(pickColorIndex([0, 1, 2, 3], [1], 12)).toBe(4);
  });

  it('falls back to a color unused by edge-adjacent rectangles when the palette is globally used', () => {
    const all = Array.from({ length: 12 }, (_, index) => index);
    expect(pickColorIndex(all, [0, 1], 12)).toBe(2);
  });

  it('chooses the fewest-conflict color when adjacent rectangles exhaust the palette', () => {
    expect(pickColorIndex([0, 1, 2], [0, 0, 1, 2], 3)).toBe(1);
  });

  it('breaks fewest-conflict ties by the lowest palette index', () => {
    expect(pickColorIndex([0, 1, 2], [0, 1, 2], 3)).toBe(0);
    expect(pickColorIndex([0, 1, 2], [2, 2, 1, 1], 3)).toBe(0);
  });

  it('never returns an index outside the palette', () => {
    expect(pickColorIndex([0], [0], 1)).toBe(0);
    expect(pickColorIndex([], [], 1)).toBe(0);
  });

  it('is deterministic for identical inputs', () => {
    const all = [0, 1, 2];
    const adjacent = [0, 1];
    expect(pickColorIndex(all, adjacent, 12)).toBe(pickColorIndex(all, adjacent, 12));
  });

  it('ignores out-of-range indices in the adjacent conflict tally', () => {
    expect(pickColorIndex([0, 1], [1, 1, 0, 99], 2)).toBe(0);
  });
});

describe('palette', () => {
  it('exposes twelve visually distinct colors and a matching size', () => {
    expect(rectPalette).toHaveLength(12);
    expect(PALETTE_SIZE).toBe(12);
    expect(new Set(rectPalette).size).toBe(rectPalette.length);
  });
});
