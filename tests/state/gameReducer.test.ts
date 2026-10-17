import { DEFAULT_PUZZLE } from '../../src/data';
import type { Rect } from '../../src/domain/types';
import { createInitialState, gameReducer, type GameState } from '../../src/state/gameReducer';

const SOLUTION: readonly Rect[] = DEFAULT_PUZZLE.solution!;

function placeRect(state: GameState, rect: Rect): GameState {
  const first = gameReducer(state, { type: 'selectCell', coord: { row: rect.row, col: rect.col } });
  return gameReducer(first, {
    type: 'selectCell',
    coord: { row: rect.row + rect.height - 1, col: rect.col + rect.width - 1 },
  });
}

function placeSolution(state: GameState): GameState {
  return SOLUTION.reduce(placeRect, state);
}

describe('gameReducer', () => {
  it('starts with an empty board and a hint', () => {
    const state = createInitialState(DEFAULT_PUZZLE);
    expect(state.placed).toEqual([]);
    expect(state.pending).toBeNull();
    expect(state.won).toBe(false);
    expect(state.feedback?.kind).toBe('info');
  });

  it('records the first corner without placing a rectangle', () => {
    const state = gameReducer(createInitialState(DEFAULT_PUZZLE), {
      type: 'selectCell',
      coord: { row: 0, col: 0 },
    });
    expect(state.pending).toEqual({ row: 0, col: 0 });
    expect(state.placed).toEqual([]);
  });

  it('accepts a valid rectangle and clears the pending corner', () => {
    const state = placeRect(createInitialState(DEFAULT_PUZZLE), SOLUTION[0]!);
    expect(state.placed).toHaveLength(1);
    expect(state.pending).toBeNull();
    expect(state.feedback?.kind).toBe('success');
  });

  it('normalizes corners so selection order does not matter', () => {
    const forward = placeRect(createInitialState(DEFAULT_PUZZLE), SOLUTION[0]!);
    const reverse = gameReducer(
      gameReducer(createInitialState(DEFAULT_PUZZLE), { type: 'selectCell', coord: { row: 1, col: 1 } }),
      { type: 'selectCell', coord: { row: 0, col: 0 } },
    );
    expect(reverse.placed).toEqual(forward.placed);
  });

  it('rejects an invalid move without corrupting the board', () => {
    const state = gameReducer(
      gameReducer(createInitialState(DEFAULT_PUZZLE), { type: 'selectCell', coord: { row: 0, col: 0 } }),
      { type: 'selectCell', coord: { row: 0, col: 0 } },
    );
    expect(state.placed).toEqual([]);
    expect(state.pending).toBeNull();
    expect(state.feedback?.kind).toBe('error');
  });

  it('rejects overlapping placements', () => {
    let state = placeRect(createInitialState(DEFAULT_PUZZLE), SOLUTION[0]!);
    state = gameReducer(state, { type: 'selectCell', coord: { row: 1, col: 1 } });
    state = gameReducer(state, { type: 'selectCell', coord: { row: 1, col: 2 } });
    expect(state.placed).toHaveLength(1);
    expect(state.feedback?.kind).toBe('error');
  });

  it('cancels a pending selection', () => {
    let state = gameReducer(createInitialState(DEFAULT_PUZZLE), {
      type: 'selectCell',
      coord: { row: 3, col: 3 },
    });
    state = gameReducer(state, { type: 'cancel' });
    expect(state.pending).toBeNull();
  });

  it('restarts back to the initial state', () => {
    const played = placeRect(createInitialState(DEFAULT_PUZZLE), SOLUTION[0]!);
    const restarted = gameReducer(played, { type: 'restart' });
    expect(restarted.placed).toEqual([]);
    expect(restarted.won).toBe(false);
  });

  it('declares victory only after the full solution is placed', () => {
    const partial = SOLUTION.slice(0, -1).reduce(placeRect, createInitialState(DEFAULT_PUZZLE));
    expect(partial.won).toBe(false);

    const solved = placeSolution(createInitialState(DEFAULT_PUZZLE));
    expect(solved.placed).toHaveLength(SOLUTION.length);
    expect(solved.won).toBe(true);
    expect(solved.feedback?.kind).toBe('success');
  });

  it('ignores further input after victory', () => {
    const solved = placeSolution(createInitialState(DEFAULT_PUZZLE));
    const after = gameReducer(solved, { type: 'selectCell', coord: { row: 0, col: 0 } });
    expect(after).toBe(solved);
  });
});
