import { DEFAULT_PUZZLE } from '../../src/data';
import type { Coord, Rect } from '../../src/domain/types';
import { createInitialState, gameReducer, type GameState } from '../../src/state/gameReducer';
import {
  REMOVAL_FEEDBACK_MS,
  REMOVAL_NOTICE_MS,
  REMOVAL_REDUCED_MOTION_MS,
  cancelRemoval,
  completeRemoval,
  createRemovalSession,
  findPlacedRectAt,
  removalFeedbackDurationMs,
  shouldShakeRemoval,
  startRemoval,
  type RemovalSession,
} from '../../src/ui/endlessRemoval';

const FIRST = DEFAULT_PUZZLE.solution[0]!;
const SECOND = DEFAULT_PUZZLE.solution[1]!;
const INVALID: Rect = { row: 0, col: 0, width: 1, height: 1 };

function cellOf(rect: Rect): Coord {
  return { row: rect.row, col: rect.col };
}

function place(state: GameState, rect: Rect): GameState {
  return gameReducer(state, { type: 'placeRect', rect });
}

function remove(state: GameState, coord: Coord): GameState {
  return gameReducer(state, { type: 'tapCell', coord });
}

function boardWith(...rects: readonly Rect[]): GameState {
  return rects.reduce<GameState>((state, rect) => place(state, rect), createInitialState(DEFAULT_PUZZLE));
}

interface StartedRemoval {
  readonly session: RemovalSession;
  readonly id: number;
}

function begin(state: GameState, session: RemovalSession, coord: Coord): StartedRemoval {
  const started = startRemoval(session, state.placed, coord);
  if (started.pending === null) {
    throw new Error('Expected a pending removal.');
  }
  return { session: started.session, id: started.pending.id };
}

function finish(
  started: StartedRemoval,
  previous: GameState,
  next: GameState,
): ReturnType<typeof completeRemoval> {
  return completeRemoval(started.session, started.id, previous, next);
}

describe('removal session scope', () => {
  it('starts empty for each puzzle session', () => {
    const session = createRemovalSession();
    expect(session).toEqual({ removalCount: 0, pending: null, nextId: 1 });
    expect(createRemovalSession()).not.toBe(session);
  });

  it('does not share counts between two sessions', () => {
    const state = boardWith(FIRST);
    const started = begin(state, createRemovalSession(), cellOf(FIRST));
    const removed = remove(state, cellOf(FIRST));
    const completed = finish(started, state, removed);

    expect(completed.session.removalCount).toBe(1);
    expect(createRemovalSession().removalCount).toBe(0);
  });
});

describe('finding the tapped rectangle', () => {
  it('returns the placed rectangle that contains the cell', () => {
    const state = boardWith(FIRST, SECOND);

    expect(findPlacedRectAt(state.placed, cellOf(FIRST))?.rect).toEqual(FIRST);
    expect(findPlacedRectAt(state.placed, cellOf(SECOND))?.rect).toEqual(SECOND);
  });

  it('returns null for an empty or clue-only cell', () => {
    const state = boardWith(FIRST);

    expect(findPlacedRectAt(state.placed, cellOf(SECOND))).toBeNull();
  });
});

describe('starting a removal', () => {
  it('marks a placed rectangle as pending without counting yet', () => {
    const state = boardWith(FIRST);
    const session = createRemovalSession();

    const started = startRemoval(session, state.placed, cellOf(FIRST));

    expect(started.pending).toEqual({ id: 1, rect: FIRST, coord: cellOf(FIRST) });
    expect(started.session.pending).toEqual(started.pending);
    expect(started.session.removalCount).toBe(0);
    expect(started.session.nextId).toBe(2);
  });

  it('does not start for an empty cell and leaves the session untouched', () => {
    const state = boardWith(FIRST);
    const session = createRemovalSession();

    const started = startRemoval(session, state.placed, cellOf(SECOND));

    expect(started.pending).toBeNull();
    expect(started.session).toBe(session);
  });

  it('does not start for a rejected or unit placement', () => {
    const rejected = place(createInitialState(DEFAULT_PUZZLE), INVALID);
    const started = startRemoval(createRemovalSession(), rejected.placed, cellOf(INVALID));

    expect(rejected.placed).toHaveLength(0);
    expect(started.pending).toBeNull();
    expect(started.session.removalCount).toBe(0);
  });

  it('ignores additional starts while a removal is pending', () => {
    const state = boardWith(FIRST, SECOND);
    const first = startRemoval(createRemovalSession(), state.placed, cellOf(FIRST));

    const second = startRemoval(first.session, state.placed, cellOf(SECOND));

    expect(second.pending).toBeNull();
    expect(second.session).toBe(first.session);
  });

  it('uses a new id only for a real removal', () => {
    const state = boardWith(FIRST);
    const session = createRemovalSession();

    const empty = startRemoval(session, state.placed, cellOf(SECOND));
    const real = startRemoval(empty.session, state.placed, cellOf(FIRST));

    expect(empty.session.nextId).toBe(1);
    expect(real.pending?.id).toBe(1);
    expect(real.session.nextId).toBe(2);
  });
});

describe('completing a removal', () => {
  it('increments exactly once when the reducer removed the rectangle', () => {
    const state = boardWith(FIRST, SECOND);
    const started = begin(state, createRemovalSession(), cellOf(FIRST));
    const removed = remove(state, cellOf(FIRST));

    const completed = finish(started, state, removed);

    expect(completed.removed).toBe(true);
    expect(completed.session.removalCount).toBe(1);
    expect(completed.session.pending).toBeNull();
  });

  it('ignores a duplicate completion callback for the same id', () => {
    const state = boardWith(FIRST);
    const started = begin(state, createRemovalSession(), cellOf(FIRST));
    const removed = remove(state, cellOf(FIRST));
    const completed = finish(started, state, removed);

    const duplicate = completeRemoval(completed.session, started.id, state, removed);

    expect(duplicate.removed).toBe(false);
    expect(duplicate.session.removalCount).toBe(1);
    expect(duplicate.session).toBe(completed.session);
  });

  it('ignores a stale completion id', () => {
    const state = boardWith(FIRST);
    const started = begin(state, createRemovalSession(), cellOf(FIRST));
    const removed = remove(state, cellOf(FIRST));

    const stale = completeRemoval(started.session, started.id + 99, state, removed);

    expect(stale.removed).toBe(false);
    expect(stale.session).toBe(started.session);
  });

  it('does not count when the reducer left the board unchanged', () => {
    const state = boardWith(FIRST);
    const started = begin(state, createRemovalSession(), cellOf(FIRST));

    const completed = finish(started, state, state);

    expect(completed.removed).toBe(false);
    expect(completed.session.removalCount).toBe(0);
    expect(completed.session.pending).toBeNull();
  });

  it('does not count when the pending rectangle was not on the previous board', () => {
    const state = boardWith(FIRST);
    const started = begin(state, createRemovalSession(), cellOf(FIRST));
    const empty = createInitialState(DEFAULT_PUZZLE);

    const completed = finish(started, empty, empty);

    expect(completed.removed).toBe(false);
    expect(completed.session.removalCount).toBe(0);
    expect(completed.session.pending).toBeNull();
  });

  it('removes the correct rectangle when several are placed', () => {
    const state = boardWith(FIRST, SECOND);
    const started = begin(state, createRemovalSession(), cellOf(FIRST));
    const removed = remove(state, cellOf(FIRST));

    const completed = finish(started, state, removed);

    expect(completed.removed).toBe(true);
    expect(removed.placed.map((entry) => entry.rect)).toEqual([SECOND]);
  });
});

describe('counting rules', () => {
  it('counts two separate removals independently', () => {
    const state = boardWith(FIRST, SECOND);

    const first = begin(state, createRemovalSession(), cellOf(FIRST));
    const afterFirst = remove(state, cellOf(FIRST));
    const firstDone = finish(first, state, afterFirst);
    expect(firstDone.session.removalCount).toBe(1);

    const second = begin(afterFirst, firstDone.session, cellOf(SECOND));
    const afterSecond = remove(afterFirst, cellOf(SECOND));
    const secondDone = finish(second, afterFirst, afterSecond);

    expect(secondDone.session.removalCount).toBe(2);
    expect(afterSecond.placed).toHaveLength(0);
  });

  it('counts a newly re-placed rectangle again', () => {
    let session = createRemovalSession();
    let state = boardWith(FIRST);

    for (const expected of [1, 2]) {
      const started = begin(state, session, cellOf(FIRST));
      const removed = remove(state, cellOf(FIRST));
      const completed = finish(started, state, removed);

      expect(completed.session.removalCount).toBe(expected);
      expect(completed.removed).toBe(true);

      session = completed.session;
      state = place(removed, FIRST);
    }
  });

  it('does not count an empty tap', () => {
    const state = boardWith(FIRST);
    const session = createRemovalSession();

    const started = startRemoval(session, state.placed, cellOf(SECOND));

    expect(started.pending).toBeNull();
    expect(started.session.removalCount).toBe(0);
  });
});

describe('cancelling a pending removal', () => {
  it('clears the pending removal without counting it', () => {
    const state = boardWith(FIRST);
    const started = begin(state, createRemovalSession(), cellOf(FIRST));

    const cancelled = cancelRemoval(started.session);

    expect(cancelled.pending).toBeNull();
    expect(cancelled.removalCount).toBe(0);
    expect(cancelled.nextId).toBe(started.session.nextId);
  });

  it('rejects a completion that arrives after cancellation', () => {
    const state = boardWith(FIRST);
    const started = begin(state, createRemovalSession(), cellOf(FIRST));
    const cancelled = cancelRemoval(started.session);
    const removed = remove(state, cellOf(FIRST));

    const late = completeRemoval(cancelled, started.id, state, removed);

    expect(late.removed).toBe(false);
    expect(late.session.removalCount).toBe(0);
  });

  it('is a no-op when nothing is pending', () => {
    const session = createRemovalSession();
    expect(cancelRemoval(session)).toBe(session);
  });
});

describe('feedback timing', () => {
  it('uses the standard and reduced-motion durations', () => {
    expect(REMOVAL_FEEDBACK_MS).toBe(200);
    expect(REMOVAL_REDUCED_MOTION_MS).toBe(120);
    expect(removalFeedbackDurationMs(false)).toBe(REMOVAL_FEEDBACK_MS);
    expect(removalFeedbackDurationMs(true)).toBe(REMOVAL_REDUCED_MOTION_MS);
  });

  it('shakes only when motion is allowed', () => {
    expect(shouldShakeRemoval(false)).toBe(true);
    expect(shouldShakeRemoval(true)).toBe(false);
  });

  it('keeps the penalty notice visible for the requested window', () => {
    expect(REMOVAL_NOTICE_MS).toBe(700);
  });
});

describe('classic mode safety', () => {
  it('keeps the shared immediate tap-removal semantics for classic callers', () => {
    const state = boardWith(FIRST, SECOND);

    const next = remove(state, cellOf(FIRST));

    expect(next.placed.map((entry) => entry.rect)).toEqual([SECOND]);
    expect(next.feedback).toEqual({ kind: 'info', key: 'feedback.removed' });
  });
});
