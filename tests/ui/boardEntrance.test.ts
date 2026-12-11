jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: { Light: 'light', Rigid: 'rigid', Medium: 'medium' },
  impactAsync: jest.fn(() => Promise.resolve()),
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
  },
}));

import * as React from 'react';

import { DEFAULT_PUZZLE } from '../../src/data';
import { createEndlessRun, endlessReducer } from '../../src/state/endlessRun';
import {
  Board,
  boardEntranceDurationMs,
  boardEntranceRowDelayMs,
  shouldAnimateBoardEntrance,
} from '../../src/ui/Board';
import { endlessBoardEntranceKey } from '../../src/ui/EndlessScreen';

const { renderToStaticMarkup } = require('react-dom/server') as {
  renderToStaticMarkup: (element: React.ReactElement) => string;
};

function renderBoard(entranceKey?: string): string {
  return renderToStaticMarkup(
    React.createElement(Board, {
      puzzle: DEFAULT_PUZZLE,
      placed: [],
      boardSize: 320,
      onPlaceRect: () => undefined,
      onTapCell: () => undefined,
      entranceKey,
    }),
  );
}

describe('board entrance timing', () => {
  it('starts the first row immediately and staggers later rows by 18ms', () => {
    expect(boardEntranceRowDelayMs(0)).toBe(0);
    expect(boardEntranceRowDelayMs(1)).toBe(18);
    expect(boardEntranceRowDelayMs(6)).toBe(108);
  });

  it('caps the row stagger at 120ms for large boards', () => {
    expect(boardEntranceRowDelayMs(7)).toBe(120);
    expect(boardEntranceRowDelayMs(20)).toBe(120);
  });

  it('keeps the board fade at its full 220ms duration', () => {
    expect(boardEntranceDurationMs(1)).toBe(220);
    expect(boardEntranceDurationMs(4)).toBe(220);
  });

  it('extends only enough for the last row of a tall board to finish', () => {
    expect(boardEntranceDurationMs(7)).toBe(228);
    expect(boardEntranceDurationMs(100)).toBe(240);
  });

  it('treats invalid row counts and indices safely', () => {
    expect(boardEntranceRowDelayMs(-3)).toBe(0);
    expect(boardEntranceDurationMs(0)).toBe(220);
    expect(boardEntranceDurationMs(-5)).toBe(220);
  });

  it('skips the animation when reduced motion is enabled', () => {
    expect(shouldAnimateBoardEntrance(false)).toBe(true);
    expect(shouldAnimateBoardEntrance(true)).toBe(false);
  });
});

describe('endless board entrance identity', () => {
  function solve(run: ReturnType<typeof createEndlessRun>): ReturnType<typeof createEndlessRun> {
    return endlessReducer(run, {
      type: 'solve',
      ordinal: run.ordinal,
      nowMs: 0,
      rectCount: run.puzzle.solution.length,
      removalCount: 0,
    });
  }

  it('uses the active run identity', () => {
    const run = createEndlessRun(123, 0);

    expect(endlessBoardEntranceKey(run)).toBe(
      `${run.seed}:${run.ordinal}:${run.puzzle.id}`,
    );
  });

  it('does not change when a puzzle is solved, so no entrance plays behind the popup', () => {
    const run = createEndlessRun(123, 0);
    const solved = solve(run);

    expect(solved.ordinal).toBe(run.ordinal);
    expect(solved.puzzle).toBe(run.puzzle);
    expect(endlessBoardEntranceKey(solved)).toBe(endlessBoardEntranceKey(run));
  });

  it('changes only when Next activates the following puzzle', () => {
    const run = createEndlessRun(123, 0);
    const solved = solve(run);
    const advanced = endlessReducer(solved, { type: 'next', nowMs: 0 });

    expect(advanced.ordinal).toBe(run.ordinal + 1);
    expect(endlessBoardEntranceKey(advanced)).not.toBe(endlessBoardEntranceKey(run));
  });

  it('keeps repeated puzzle IDs distinct by run ordinal and seed', () => {
    const run = createEndlessRun(123, 0);
    const repeatedPuzzle = {
      ...run,
      ordinal: run.ordinal + 5,
      puzzle: run.puzzle,
    };
    const differentSeed = {
      ...run,
      seed: run.seed + 1,
    };

    expect(endlessBoardEntranceKey(repeatedPuzzle)).not.toBe(
      endlessBoardEntranceKey(run),
    );
    expect(endlessBoardEntranceKey(differentSeed)).not.toBe(
      endlessBoardEntranceKey(run),
    );
  });
});

describe('board entrance render', () => {
  it('starts a new entrance identity hidden so the entrance can play', () => {
    const html = renderBoard('endless:0:puzzle');

    expect(html).toContain('opacity:0');
  });

  it('starts a Classic board hidden too, because it has no entrance key', () => {
    const html = renderBoard();

    expect(html).toContain('opacity:0');
  });
});
