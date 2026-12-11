import { DEFAULT_PUZZLE } from '../../src/data';
import { rectsEqual, rectsShareEdge } from '../../src/domain/geometry';
import type { Rect } from '../../src/domain/types';
import { createInitialState, gameReducer, type GameState } from '../../src/state/gameReducer';
import { starsForRemovals } from '../../src/state/starRating';

// These tests check behaviour against the old hand-made puzzles, which stay
// as fixtures now that the app ships the generated catalog.
jest.mock('../../src/data/puzzles', () => ({
  RAW_PUZZLES: jest.requireActual('../fixtures/legacyPuzzles').LEGACY_RAW_PUZZLES,
}));

const SOLUTION: readonly Rect[] = DEFAULT_PUZZLE.solution;

function rectsOf(state: GameState): readonly Rect[] {
  return state.placed.map((entry) => entry.rect);
}

function entryFor(state: GameState, rect: Rect) {
  return state.placed.find((entry) => rectsEqual(entry.rect, rect));
}

function placeSolution(state: GameState): GameState {
  return SOLUTION.reduce((acc, rect) => gameReducer(acc, { type: 'placeRect', rect }), state);
}

function place(state: GameState, ...rects: readonly Rect[]): GameState {
  return rects.reduce((acc, rect) => gameReducer(acc, { type: 'placeRect', rect }), state);
}

describe('gameReducer', () => {
  it('starts with an empty board and a hint', () => {
    const state = createInitialState(DEFAULT_PUZZLE);
    expect(state.placed).toEqual([]);
    expect(state.won).toBe(false);
    expect(state.feedback?.kind).toBe('info');
  });

  it('accepts a valid rectangle', () => {
    const state = gameReducer(createInitialState(DEFAULT_PUZZLE), {
      type: 'placeRect',
      rect: SOLUTION[0]!,
    });
    expect(state.placed).toEqual([{ rect: SOLUTION[0], colorIndex: 0 }]);
    expect(state.won).toBe(false);
    expect(state.feedback?.kind).toBe('success');
  });

  it('rejects a rectangle whose area does not match its clue', () => {
    const state = gameReducer(createInitialState(DEFAULT_PUZZLE), {
      type: 'placeRect',
      rect: { row: 0, col: 0, width: 1, height: 1 },
    });
    expect(state.placed).toEqual([]);
    expect(state.feedback?.kind).toBe('error');
  });

  it('rejects an overlapping rectangle and preserves existing placements', () => {
    let state = gameReducer(createInitialState(DEFAULT_PUZZLE), {
      type: 'placeRect',
      rect: SOLUTION[0]!,
    });
    state = gameReducer(state, {
      type: 'placeRect',
      rect: { ...SOLUTION[0]! },
    });
    expect(rectsOf(state)).toEqual([SOLUTION[0]]);
    expect(state.feedback?.kind).toBe('error');
  });

  it('rejects an out-of-bounds rectangle without corrupting the board', () => {
    const state = gameReducer(createInitialState(DEFAULT_PUZZLE), {
      type: 'placeRect',
      rect: { row: 3, col: 3, width: 2, height: 2 },
    });
    expect(state.placed).toEqual([]);
    expect(state.feedback?.kind).toBe('error');
  });

  it('restarts back to the initial state', () => {
    const played = gameReducer(createInitialState(DEFAULT_PUZZLE), {
      type: 'placeRect',
      rect: SOLUTION[0]!,
    });
    const restarted = gameReducer(played, { type: 'restart' });
    expect(restarted.placed).toEqual([]);
    expect(restarted.won).toBe(false);
  });

  it('declares victory only after the full solution is placed', () => {
    const partial = SOLUTION.slice(0, -1).reduce(
      (acc, rect) => gameReducer(acc, { type: 'placeRect', rect }),
      createInitialState(DEFAULT_PUZZLE),
    );
    expect(partial.won).toBe(false);

    const solved = placeSolution(createInitialState(DEFAULT_PUZZLE));
    expect(solved.placed).toHaveLength(SOLUTION.length);
    expect(solved.won).toBe(true);
    expect(solved.feedback?.kind).toBe('success');
  });

  it('ignores placement after victory', () => {
    const solved = placeSolution(createInitialState(DEFAULT_PUZZLE));
    const after = gameReducer(solved, { type: 'placeRect', rect: { row: 0, col: 0, width: 1, height: 1 } });
    expect(after).toBe(solved);
  });

  it('removes a placed rectangle when one of its cells is tapped', () => {
    let state = gameReducer(createInitialState(DEFAULT_PUZZLE), {
      type: 'placeRect',
      rect: SOLUTION[0]!,
    });
    state = gameReducer(state, { type: 'tapCell', coord: { row: 0, col: 0 } });
    expect(state.placed).toEqual([]);
    expect(state.feedback).toEqual({ kind: 'info', key: 'feedback.removed' });
  });

  it('removes only the tapped rectangle and preserves the others', () => {
    const removed = SOLUTION[1]!;
    let state = placeSolution(createInitialState(DEFAULT_PUZZLE));
    state = gameReducer(state, { type: 'tapCell', coord: { row: removed.row, col: removed.col } });

    expect(state.placed).toHaveLength(SOLUTION.length - 1);
    expect(entryFor(state, removed)).toBeUndefined();
    for (const rect of SOLUTION) {
      if (rect !== removed) {
        expect(entryFor(state, rect)).toBeDefined();
      }
    }
  });

  it('releases removed cells so they can be used again', () => {
    let state = gameReducer(createInitialState(DEFAULT_PUZZLE), {
      type: 'placeRect',
      rect: SOLUTION[0]!,
    });
    state = gameReducer(state, { type: 'tapCell', coord: { row: 0, col: 0 } });
    state = gameReducer(state, { type: 'placeRect', rect: SOLUTION[0]! });

    expect(rectsOf(state)).toEqual([SOLUTION[0]]);
    expect(state.feedback?.kind).toBe('success');
  });

  it('recalculates victory after a removal', () => {
    let state = placeSolution(createInitialState(DEFAULT_PUZZLE));
    expect(state.won).toBe(true);

    state = gameReducer(state, { type: 'tapCell', coord: { row: 0, col: 0 } });
    expect(state.won).toBe(false);
    expect(state.placed).toHaveLength(SOLUTION.length - 1);
  });

  it('does nothing when an empty or uncovered cell is tapped', () => {
    const state = createInitialState(DEFAULT_PUZZLE);
    expect(gameReducer(state, { type: 'tapCell', coord: { row: 1, col: 0 } })).toBe(state);
    expect(gameReducer(state, { type: 'tapCell', coord: { row: 0, col: 0 } })).toBe(state);
  });

  it('restarts after both additions and removals', () => {
    let state = gameReducer(createInitialState(DEFAULT_PUZZLE), {
      type: 'placeRect',
      rect: SOLUTION[0]!,
    });
    state = gameReducer(state, { type: 'tapCell', coord: { row: 0, col: 0 } });
    state = gameReducer(state, { type: 'placeRect', rect: SOLUTION[1]! });

    const restarted = gameReducer(state, { type: 'restart' });
    expect(restarted.placed).toEqual([]);
    expect(restarted.won).toBe(false);
    expect(restarted.feedback?.kind).toBe('info');
  });
});

describe('gameReducer removal counter', () => {
  it('starts at zero', () => {
    expect(createInitialState(DEFAULT_PUZZLE).removalCount).toBe(0);
  });

  it('does not count placements', () => {
    const state = placeSolution(createInitialState(DEFAULT_PUZZLE));
    expect(state.removalCount).toBe(0);
  });

  it('does not count rejected placements', () => {
    const state = gameReducer(createInitialState(DEFAULT_PUZZLE), {
      type: 'placeRect',
      rect: { row: 0, col: 0, width: 1, height: 1 },
    });
    expect(state.removalCount).toBe(0);
  });

  it('does not count taps on empty cells or clue cells without a rectangle', () => {
    const initial = createInitialState(DEFAULT_PUZZLE);
    expect(gameReducer(initial, { type: 'tapCell', coord: { row: 3, col: 3 } }).removalCount).toBe(
      0,
    );
    expect(gameReducer(initial, { type: 'tapCell', coord: { row: 0, col: 0 } }).removalCount).toBe(
      0,
    );
  });

  it('increments exactly once per committed removal', () => {
    let state = gameReducer(createInitialState(DEFAULT_PUZZLE), {
      type: 'placeRect',
      rect: SOLUTION[0]!,
    });
    state = gameReducer(state, { type: 'tapCell', coord: { row: 0, col: 0 } });

    expect(state.placed).toEqual([]);
    expect(state.removalCount).toBe(1);
  });

  it('accumulates across repeated removals', () => {
    let state = placeSolution(createInitialState(DEFAULT_PUZZLE));
    state = gameReducer(state, { type: 'tapCell', coord: { row: SOLUTION[0]!.row, col: SOLUTION[0]!.col } });
    state = gameReducer(state, { type: 'tapCell', coord: { row: SOLUTION[1]!.row, col: SOLUTION[1]!.col } });

    expect(state.removalCount).toBe(2);
  });

  it('counts a removal that breaks a completed board', () => {
    let state = placeSolution(createInitialState(DEFAULT_PUZZLE));
    expect(state.won).toBe(true);

    state = gameReducer(state, { type: 'tapCell', coord: { row: 0, col: 0 } });
    expect(state.won).toBe(false);
    expect(state.removalCount).toBe(1);
  });

  it('resets on restart', () => {
    let state = gameReducer(createInitialState(DEFAULT_PUZZLE), {
      type: 'placeRect',
      rect: SOLUTION[0]!,
    });
    state = gameReducer(state, { type: 'tapCell', coord: { row: 0, col: 0 } });
    state = gameReducer(state, { type: 'restart' });

    expect(state.removalCount).toBe(0);
  });
});

describe('gameReducer classic restart penalty', () => {
  function placeFirst(state: GameState, count: number): GameState {
    return place(state, ...SOLUTION.slice(0, count));
  }

  it('adds nothing when the board is empty', () => {
    const restarted = gameReducer(createInitialState(DEFAULT_PUZZLE), {
      type: 'restartWithRemovalPenalty',
    });

    expect(restarted.removalCount).toBe(0);
    expect(restarted.audibleRemovalCount).toBe(0);
    expect(restarted.placed).toEqual([]);
  });

  it('adds one removal for one placed rectangle', () => {
    const restarted = gameReducer(placeFirst(createInitialState(DEFAULT_PUZZLE), 1), {
      type: 'restartWithRemovalPenalty',
    });

    expect(restarted.removalCount).toBe(1);
  });

  it('adds three removals for three placed rectangles', () => {
    const restarted = gameReducer(placeFirst(createInitialState(DEFAULT_PUZZLE), 3), {
      type: 'restartWithRemovalPenalty',
    });

    expect(restarted.removalCount).toBe(3);
  });

  it('adds five removals for five placed rectangles', () => {
    const restarted = gameReducer(placeFirst(createInitialState(DEFAULT_PUZZLE), 5), {
      type: 'restartWithRemovalPenalty',
    });

    expect(restarted.removalCount).toBe(5);
  });

  it('adds the placed rectangles on top of previous committed removals', () => {
    // Three placed, one manually removed: R = 1, two remain on the board.
    let state = placeFirst(createInitialState(DEFAULT_PUZZLE), 3);
    state = gameReducer(state, {
      type: 'tapCell',
      coord: { row: SOLUTION[0]!.row, col: SOLUTION[0]!.col },
    });
    expect(state.removalCount).toBe(1);

    const restarted = gameReducer(state, { type: 'restartWithRemovalPenalty' });
    expect(restarted.removalCount).toBe(3);
  });

  it('accumulates across multiple consecutive restarts', () => {
    let state = createInitialState(DEFAULT_PUZZLE);

    state = placeFirst(state, 3);
    state = gameReducer(state, { type: 'restartWithRemovalPenalty' });
    expect(state.removalCount).toBe(3);

    state = placeFirst(state, 3);
    state = gameReducer(state, { type: 'restartWithRemovalPenalty' });
    expect(state.removalCount).toBe(6);

    state = placeFirst(state, 3);
    state = gameReducer(state, { type: 'restartWithRemovalPenalty' });
    expect(state.removalCount).toBe(9);
  });

  it('clears the board and restores the initial attempt state', () => {
    const played = placeFirst(createInitialState(DEFAULT_PUZZLE), 3);
    const restarted = gameReducer(played, { type: 'restartWithRemovalPenalty' });

    expect(restarted.placed).toEqual([]);
    expect(restarted.won).toBe(false);
    expect(restarted.feedback?.kind).toBe('info');
    expect(restarted.puzzle).toBe(DEFAULT_PUZZLE);
    expect(restarted.audibleRemovalCount).toBe(0);
  });

  it('keeps restart silent by not incrementing the audible counter', () => {
    const restarted = gameReducer(placeFirst(createInitialState(DEFAULT_PUZZLE), 3), {
      type: 'restartWithRemovalPenalty',
    });

    expect(restarted.removalCount).toBe(3);
    expect(restarted.audibleRemovalCount).toBe(0);
  });

  it('keeps ordinary committed removals audible', () => {
    let state = placeFirst(createInitialState(DEFAULT_PUZZLE), 1);
    state = gameReducer(state, {
      type: 'tapCell',
      coord: { row: SOLUTION[0]!.row, col: SOLUTION[0]!.col },
    });

    expect(state.removalCount).toBe(1);
    expect(state.audibleRemovalCount).toBe(1);
  });

  it('still resets to zero for the plain restart action (Tutorial)', () => {
    let state = placeFirst(createInitialState(DEFAULT_PUZZLE), 3);
    state = gameReducer(state, {
      type: 'tapCell',
      coord: { row: SOLUTION[0]!.row, col: SOLUTION[0]!.col },
    });
    state = gameReducer(state, { type: 'restart' });

    expect(state.removalCount).toBe(0);
    expect(state.audibleRemovalCount).toBe(0);
    expect(state.placed).toEqual([]);
  });

  it('scores a restart penalty exactly like the same number of manual removals', () => {
    const K = DEFAULT_PUZZLE.solution.length;

    const restarted = gameReducer(placeFirst(createInitialState(DEFAULT_PUZZLE), 3), {
      type: 'restartWithRemovalPenalty',
    });

    let manual = placeFirst(createInitialState(DEFAULT_PUZZLE), 3);
    for (const rect of SOLUTION.slice(0, 3)) {
      manual = gameReducer(manual, { type: 'tapCell', coord: { row: rect.row, col: rect.col } });
    }

    expect(restarted.removalCount).toBe(manual.removalCount);
    expect(starsForRemovals(K, restarted.removalCount)).toBe(
      starsForRemovals(K, manual.removalCount),
    );
  });

  it('applies the unchanged star thresholds to the accumulated count', () => {
    const K = DEFAULT_PUZZLE.solution.length;

    const one = gameReducer(placeFirst(createInitialState(DEFAULT_PUZZLE), 1), {
      type: 'restartWithRemovalPenalty',
    });
    const three = gameReducer(placeFirst(createInitialState(DEFAULT_PUZZLE), 3), {
      type: 'restartWithRemovalPenalty',
    });
    const five = gameReducer(placeFirst(createInitialState(DEFAULT_PUZZLE), 5), {
      type: 'restartWithRemovalPenalty',
    });

    expect(starsForRemovals(K, one.removalCount)).toBe(3);
    expect(starsForRemovals(K, three.removalCount)).toBe(2);
    expect(starsForRemovals(K, five.removalCount)).toBe(1);
  });
});

describe('gameReducer color assignment', () => {
  const [A, B, C, D] = [SOLUTION[0]!, SOLUTION[1]!, SOLUTION[2]!, SOLUTION[3]!];

  function tapCellOf(state: GameState, rect: Rect): GameState {
    return gameReducer(state, { type: 'tapCell', coord: { row: rect.row, col: rect.col } });
  }

  it('assigns the lowest unused color to each of the first placements', () => {
    const state = place(createInitialState(DEFAULT_PUZZLE), A, B, C);
    expect(state.placed.map((entry) => entry.colorIndex)).toEqual([0, 1, 2]);
  });

  it('uses a distinct color for every placed rectangle while the palette lasts', () => {
    const solved = placeSolution(createInitialState(DEFAULT_PUZZLE));
    const used = solved.placed.map((entry) => entry.colorIndex);
    expect(new Set(used).size).toBe(used.length);
  });

  it('gives every edge-adjacent pair different colors', () => {
    const solved = placeSolution(createInitialState(DEFAULT_PUZZLE));
    for (let i = 0; i < solved.placed.length; i++) {
      for (let j = i + 1; j < solved.placed.length; j++) {
        const first = solved.placed[i]!;
        const second = solved.placed[j]!;
        if (rectsShareEdge(first.rect, second.rect)) {
          expect(first.colorIndex).not.toBe(second.colorIndex);
        }
      }
    }
  });

  it('keeps the colors of remaining rectangles when another is removed', () => {
    let state = place(createInitialState(DEFAULT_PUZZLE), A, B, C);
    state = tapCellOf(state, B);

    expect(entryFor(state, B)).toBeUndefined();
    expect(entryFor(state, A)?.colorIndex).toBe(0);
    expect(entryFor(state, C)?.colorIndex).toBe(2);
  });

  it('does not recolor existing rectangles when a new one is placed after a removal', () => {
    let state = place(createInitialState(DEFAULT_PUZZLE), A, B, C);
    state = tapCellOf(state, B);
    state = place(state, D);

    expect(entryFor(state, A)?.colorIndex).toBe(0);
    expect(entryFor(state, C)?.colorIndex).toBe(2);
    expect(entryFor(state, D)).toBeDefined();
    expect(entryFor(state, D)?.colorIndex).not.toBe(entryFor(state, A)?.colorIndex);
  });

  it('is deterministic for the same placement sequence', () => {
    const first = placeSolution(createInitialState(DEFAULT_PUZZLE));
    const second = placeSolution(createInitialState(DEFAULT_PUZZLE));
    expect(first.placed).toEqual(second.placed);
  });

  it('resets color assignment on restart', () => {
    let state = place(createInitialState(DEFAULT_PUZZLE), A, B, C);
    state = tapCellOf(state, B);
    state = gameReducer(state, { type: 'restart' });

    expect(state.placed).toEqual([]);

    const replayed = place(state, A, B, C);
    expect(replayed.placed.map((entry) => entry.colorIndex)).toEqual([0, 1, 2]);
  });
});
