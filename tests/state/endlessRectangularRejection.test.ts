jest.mock('../../src/data', () => {
  const rectangular = {
    version: 1,
    id: 'rect-6x8',
    width: 6,
    height: 8,
    clues: [{ row: 0, col: 0, value: 48 }],
    solution: [{ row: 0, col: 0, width: 6, height: 8 }],
  };

  return { PUZZLES: [rectangular] };
});

import { PUZZLES } from '../../src/data';
import { endlessPuzzleAt } from '../../src/data/endlessLadder';
import { createEndlessRun } from '../../src/state/endlessRun';

describe('Endless rectangular entry-point rejection', () => {
  it('provides a rectangular catalog fixture to the entry points', () => {
    expect(PUZZLES).toHaveLength(1);
    expect(PUZZLES[0]!.width).toBe(6);
    expect(PUZZLES[0]!.height).toBe(8);
  });

  it('rejects a rectangular catalog before endlessPuzzleAt returns a puzzle', () => {
    expect(() => endlessPuzzleAt(0, 1)).toThrow(RangeError);
    expect(() => endlessPuzzleAt(0, 1)).toThrow(
      'Rectangular boards are not supported in Endless yet.',
    );
  });

  it('rejects a rectangular catalog before createEndlessRun starts a run', () => {
    expect(() => createEndlessRun(1, 0)).toThrow(RangeError);
    expect(() => createEndlessRun(1, 0)).toThrow(
      'Rectangular boards are not supported in Endless yet.',
    );
  });
});
