import { DEFAULT_PUZZLE } from '../../src/data';
import { findHint } from '../../src/domain/hint';
import type { Puzzle, Rect } from '../../src/domain/types';
import { createInitialState, gameReducer, type GameState } from '../../src/state/gameReducer';
import { starsForRemovals } from '../../src/state/starRating';

// 4 wide, 2 tall: two 2x2 squares, clues in opposite corners.
const LEFT: Rect = { row: 0, col: 0, width: 2, height: 2 };
const RIGHT: Rect = { row: 0, col: 2, width: 2, height: 2 };
const PUZZLE: Puzzle = {
  version: 1,
  id: 'hint-test',
  width: 4,
  height: 2,
  clues: [
    { row: 0, col: 0, value: 4 },
    { row: 1, col: 3, value: 4 },
  ],
  solution: [RIGHT, LEFT],
};
const WRONG_TOP_ROW: Rect = { row: 0, col: 0, width: 4, height: 1 };

function applyHint(state: GameState): GameState {
  const hint = findHint(state.puzzle, state.placed.map((entry) => entry.rect));
  if (hint === null) {
    return state;
  }
  return gameReducer(state, { type: 'applyHint', rect: hint.rect });
}

describe('findHint', () => {
  it('reveals missing rectangles in reading order', () => {
    expect(findHint(PUZZLE, [])).toEqual({ rect: LEFT, conflicts: [] });
    expect(findHint(PUZZLE, [LEFT])).toEqual({ rect: RIGHT, conflicts: [] });
  });

  it('returns nothing when the board is already solved', () => {
    expect(findHint(PUZZLE, [LEFT, RIGHT])).toBeNull();
  });

  it('names wrong rectangles that block every missing piece', () => {
    expect(findHint(PUZZLE, [WRONG_TOP_ROW])).toEqual({
      rect: LEFT,
      conflicts: [WRONG_TOP_ROW],
    });
  });

  it('prefers a piece that fits without touching the player’s rectangles', () => {
    const wrongLeftColumn: Rect = { row: 0, col: 0, width: 1, height: 2 };
    expect(findHint(PUZZLE, [wrongLeftColumn])).toEqual({ rect: RIGHT, conflicts: [] });
  });
});

describe('applyHint', () => {
  it('places the hinted rectangle', () => {
    const state = applyHint(createInitialState(PUZZLE));
    expect(state.placed.map((entry) => entry.rect)).toEqual([LEFT]);
    expect(state.won).toBe(false);
    expect(state.feedback).toEqual({ kind: 'success', key: 'feedback.hintPlaced' });
  });

  it('takes wrong rectangles away without costing stars', () => {
    let state = gameReducer(createInitialState(PUZZLE), {
      type: 'placeRect',
      rect: WRONG_TOP_ROW,
    });
    expect(state.placed).toHaveLength(1);
    state = applyHint(state);
    expect(state.placed.map((entry) => entry.rect)).toEqual([LEFT]);
    expect(state.removalCount).toBe(0);
  });

  it('can finish the puzzle', () => {
    const state = applyHint(applyHint(createInitialState(PUZZLE)));
    expect(state.won).toBe(true);
    expect(state.feedback).toEqual({ kind: 'success', key: 'feedback.solved' });
  });

  it('solves a real catalog level with hints alone', () => {
    let state = createInitialState(DEFAULT_PUZZLE);
    for (let i = 0; i < DEFAULT_PUZZLE.solution.length; i += 1) {
      state = applyHint(state);
    }
    expect(state.won).toBe(true);
    expect(starsForRemovals(DEFAULT_PUZZLE.solution.length, state.removalCount)).toBe(3);
  });

  it('does nothing after the level is won', () => {
    const won = applyHint(applyHint(createInitialState(PUZZLE)));
    expect(gameReducer(won, { type: 'applyHint', rect: LEFT })).toBe(won);
  });
});
