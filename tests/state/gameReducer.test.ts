import { DEFAULT_PUZZLE } from '../../src/data';
import { rectsEqual } from '../../src/domain/geometry';
import type { Rect } from '../../src/domain/types';
import { createInitialState, gameReducer, type GameState } from '../../src/state/gameReducer';

const SOLUTION: readonly Rect[] = DEFAULT_PUZZLE.solution!;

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
    expect(state.nextColorIndex).toBe(0);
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
      rect: { row: 1, col: 1, width: 2, height: 1 },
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
    expect(state.feedback?.message).toBe('Rectangle removed.');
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

describe('gameReducer color stability', () => {
  const [A, B, C, D] = [SOLUTION[0]!, SOLUTION[1]!, SOLUTION[2]!, SOLUTION[3]!];

  function tapCellOf(state: GameState, rect: Rect): GameState {
    return gameReducer(state, { type: 'tapCell', coord: { row: rect.row, col: rect.col } });
  }

  it('assigns a distinct stable color index to each placed rectangle', () => {
    const state = place(createInitialState(DEFAULT_PUZZLE), A, B, C);
    expect(state.placed.map((entry) => entry.rect)).toEqual([A, B, C]);
    expect(state.placed.map((entry) => entry.colorIndex)).toEqual([0, 1, 2]);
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
    expect(entryFor(state, D)?.colorIndex).toBe(3);
  });

  it('does not reuse the color of a removed rectangle', () => {
    let state = place(createInitialState(DEFAULT_PUZZLE), A, B, C);
    state = tapCellOf(state, B);
    state = place(state, D);

    const used = state.placed.map((entry) => entry.colorIndex);
    expect(new Set(used).size).toBe(used.length);
    expect(used).not.toContain(1);
  });

  it('resets color assignment consistently on restart', () => {
    let state = place(createInitialState(DEFAULT_PUZZLE), A, B, C);
    state = tapCellOf(state, B);
    state = gameReducer(state, { type: 'restart' });

    expect(state.placed).toEqual([]);
    expect(state.nextColorIndex).toBe(0);

    const replayed = place(state, A, B, C);
    expect(replayed.placed.map((entry) => entry.colorIndex)).toEqual([0, 1, 2]);
  });
});
