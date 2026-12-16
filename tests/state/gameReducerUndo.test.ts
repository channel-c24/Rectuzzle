import { DEFAULT_PUZZLE } from '../../src/data';
import type { Rect } from '../../src/domain/types';
import {
  canRedo,
  canUndo,
  createInitialState,
  gameReducer,
  type GameAction,
  type GameState,
} from '../../src/state/gameReducer';

jest.mock('../../src/data/puzzles', () => ({
  RAW_PUZZLES: jest.requireActual('../fixtures/legacyPuzzles').LEGACY_RAW_PUZZLES,
}));

const SOLUTION: readonly Rect[] = DEFAULT_PUZZLE.solution;

function run(state: GameState, ...actions: readonly GameAction[]): GameState {
  return actions.reduce(gameReducer, state);
}

const place = (rect: Rect): GameAction => ({ type: 'placeRect', rect });
const tap = (rect: Rect): GameAction => ({ type: 'tapCell', coord: rect });
const UNDO: GameAction = { type: 'undo' };
const REDO: GameAction = { type: 'redo' };

describe('gameReducer undo / redo', () => {
  const start = createInitialState(DEFAULT_PUZZLE);

  it('has nothing to undo or redo on a fresh board', () => {
    expect(canUndo(start)).toBe(false);
    expect(canRedo(start)).toBe(false);
    expect(gameReducer(start, UNDO)).toBe(start);
    expect(gameReducer(start, REDO)).toBe(start);
  });

  it('undoes a placement as a removal and redoes it with the same colour', () => {
    const placed = run(start, place(SOLUTION[0]!), place(SOLUTION[1]!));
    const undone = gameReducer(placed, UNDO);
    expect(undone.placed).toEqual(placed.placed.slice(0, 1));
    expect(undone.removalCount).toBe(1);
    expect(undone.audibleRemovalCount).toBe(1);
    expect(canRedo(undone)).toBe(true);

    const redone = gameReducer(undone, REDO);
    expect(redone.placed).toEqual(placed.placed);
    expect(redone.removalCount).toBe(1);
    expect(canRedo(redone)).toBe(false);
  });

  it('undoes a tap removal by putting the rectangle back without refunding it', () => {
    const placed = run(start, place(SOLUTION[0]!), place(SOLUTION[1]!));
    const removed = gameReducer(placed, tap(SOLUTION[0]!));
    expect(removed.removalCount).toBe(1);

    const restored = gameReducer(removed, UNDO);
    expect(restored.placed).toHaveLength(2);
    expect(restored.placed).toEqual(expect.arrayContaining(placed.placed));
    expect(restored.removalCount).toBe(1);

    const removedAgain = gameReducer(restored, REDO);
    expect(removedAgain.placed).toEqual(removed.placed);
    expect(removedAgain.removalCount).toBe(2);
  });

  it('walks back through several moves in order', () => {
    const placed = run(start, place(SOLUTION[0]!), place(SOLUTION[1]!), place(SOLUTION[2]!));
    const back = run(placed, UNDO, UNDO, UNDO);
    expect(back.placed).toEqual([]);
    expect(canUndo(back)).toBe(false);
    const forward = run(back, REDO, REDO, REDO);
    expect(forward.placed).toEqual(placed.placed);
  });

  it('clears redo after a new move', () => {
    const undone = run(start, place(SOLUTION[0]!), UNDO);
    expect(canRedo(undone)).toBe(true);
    const moved = gameReducer(undone, place(SOLUTION[1]!));
    expect(canRedo(moved)).toBe(false);
  });

  it('ignores rejected placements and empty taps in history', () => {
    const state = run(
      start,
      place({ row: 0, col: 0, width: 1, height: 1 }),
      { type: 'tapCell', coord: { row: 0, col: 0 } },
    );
    expect(canUndo(state)).toBe(false);
  });

  it('locks undo and redo once the puzzle is solved', () => {
    const solved = run(start, ...SOLUTION.map(place));
    expect(solved.won).toBe(true);
    expect(canUndo(solved)).toBe(false);
    expect(gameReducer(solved, UNDO)).toBe(solved);
  });

  it('a restart clears the history', () => {
    const placed = run(start, place(SOLUTION[0]!), UNDO, place(SOLUTION[1]!));
    const restarted = gameReducer(placed, { type: 'restartWithRemovalPenalty' });
    expect(canUndo(restarted)).toBe(false);
    expect(canRedo(restarted)).toBe(false);
  });
});
