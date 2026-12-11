import { DEFAULT_PUZZLE } from '../../src/data';
import { createInitialState } from '../../src/state/gameReducer';
import { applyBoardPlacement, reportCommittedRemoval } from '../../src/ui/EndlessPuzzle';
import type { RemovalCompletion } from '../../src/ui/endlessRemoval';

describe('applyBoardPlacement', () => {
  it('reports a win only on the final solution placement', () => {
    let state = createInitialState(DEFAULT_PUZZLE);
    const wins: boolean[] = [];

    for (const rect of DEFAULT_PUZZLE.solution) {
      const transition = applyBoardPlacement(state, rect);
      wins.push(transition.justWon);
      state = transition.state;
    }

    expect(wins.filter(Boolean)).toHaveLength(1);
    expect(wins[wins.length - 1]).toBe(true);
    expect(state.won).toBe(true);
    expect(state.placed).toHaveLength(DEFAULT_PUZZLE.clues.length);
  });

  it('does not report a win for an invalid placement', () => {
    const state = createInitialState(DEFAULT_PUZZLE);
    const transition = applyBoardPlacement(state, { row: 0, col: 0, width: 1, height: 1 });

    expect(transition.justWon).toBe(false);
    expect(transition.state.won).toBe(false);
    expect(transition.state.placed).toHaveLength(0);
    expect(transition.state.feedback?.kind).toBe('error');
  });

  it('does not report another win after the board is solved', () => {
    const solved = DEFAULT_PUZZLE.solution.reduce(
      (state, rect) => applyBoardPlacement(state, rect).state,
      createInitialState(DEFAULT_PUZZLE),
    );

    const repeat = applyBoardPlacement(solved, DEFAULT_PUZZLE.solution[0]!);

    expect(solved.won).toBe(true);
    expect(repeat.justWon).toBe(false);
    expect(repeat.state).toBe(solved);
  });
});

function completion(removed: boolean, removalCount: number): RemovalCompletion {
  return {
    removed,
    session: { removalCount, pending: null, nextId: removalCount + 1 },
  };
}

describe('reportCommittedRemoval', () => {
  it('reports the cumulative count only for a committed removal', () => {
    const onRemovalCountChange = jest.fn();

    reportCommittedRemoval(completion(true, 2), onRemovalCountChange);

    expect(onRemovalCountChange).toHaveBeenCalledTimes(1);
    expect(onRemovalCountChange).toHaveBeenCalledWith(2);
  });

  it('does not report an uncommitted removal animation', () => {
    const onRemovalCountChange = jest.fn();

    reportCommittedRemoval(completion(false, 1), onRemovalCountChange);

    expect(onRemovalCountChange).not.toHaveBeenCalled();
  });

  it('allows callers to omit the callback', () => {
    expect(() => reportCommittedRemoval(completion(true, 1))).not.toThrow();
  });
});
