import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Coord, Puzzle, Rect } from '../domain/types';
import {
  canRedo,
  canUndo,
  createInitialState,
  gameReducer,
  type GameState,
} from '../state/gameReducer';
import { useRemovalCountSound, useSoundFeedback } from './audio';
import { Board } from './Board';
import { UndoRedoControls } from './components/UndoRedoControls';
import {
  REMOVAL_FALLBACK_GRACE_MS,
  REMOVAL_FEEDBACK_MS,
  cancelRemoval,
  completeRemoval,
  createRemovalSession,
  startRemoval,
  type PendingRemoval,
  type RemovalCompletion,
  type RemovalEffect,
  type RemovalSession,
} from './endlessRemoval';
import { useHapticFeedback, useRemovalCountHaptic } from './haptics';
import { usePlacementFeedback } from './placementFeedback';
import { spacing } from './theme';

interface EndlessPuzzleProps {
  readonly puzzle: Puzzle;
  readonly ordinal: number;
  readonly boardSize: number;
  readonly onSolved: (
    ordinal: number,
    rectCount: number,
    removalCount: number,
  ) => boolean;
  /**
   * Reports the cumulative committed removal count for the active puzzle.
   * Uncommitted, cancelled, stale, and duplicate completions never report.
   */
  readonly onRemovalCountChange?: (count: number) => void;
  /**
   * Changes when a new puzzle becomes the active one. The fallback keeps the
   * session identity unique in tests and any caller that omits the prop.
   */
  readonly boardEntranceKey?: string;
}

export interface BoardPlacementTransition {
  readonly state: GameState;
  readonly justWon: boolean;
}

export function applyBoardPlacement(state: GameState, rect: Rect): BoardPlacementTransition {
  const nextState = gameReducer(state, { type: 'placeRect', rect });
  return { state: nextState, justWon: !state.won && nextState.won };
}

/**
 * Reports a removal count only when the removal genuinely committed. Preview,
 * cancelled, stale, and duplicate completions all return `removed: false`, so
 * they can never affect the run's authoritative removal count.
 */
export function reportCommittedRemoval(
  completion: RemovalCompletion,
  onRemovalCountChange?: (count: number) => void,
): void {
  if (completion.removed) {
    onRemovalCountChange?.(completion.session.removalCount);
  }
}

export function EndlessPuzzle({
  puzzle,
  ordinal,
  boardSize,
  onSolved,
  onRemovalCountChange,
  boardEntranceKey,
}: EndlessPuzzleProps) {
  return (
    <EndlessPuzzleSession
      key={`${ordinal}:${puzzle.id}`}
      puzzle={puzzle}
      ordinal={ordinal}
      boardSize={boardSize}
      onSolved={onSolved}
      onRemovalCountChange={onRemovalCountChange}
      boardEntranceKey={boardEntranceKey}
    />
  );
}

function EndlessPuzzleSession({
  puzzle,
  ordinal,
  boardSize,
  onSolved,
  onRemovalCountChange,
  boardEntranceKey,
}: EndlessPuzzleProps) {
  const [state, setState] = useState(() => createInitialState(puzzle));
  const stateRef = useRef(state);
  stateRef.current = state;

  // Default placement options keep Light on a successful Endless puzzle
  // completion; Endless run completion has no haptic of its own.
  const haptics = useHapticFeedback();
  const sound = useSoundFeedback();
  const placementFeedback = usePlacementFeedback(state, haptics, {
    // The winning attempt is consumed by flushPending; its completion sound is
    // gated on the accepted result below instead of the transient won state.
    onEvent: (event, next) => {
      if (event.kind === 'accepted' && !next.won) {
        sound.placement();
      }
    },
  });
  useRemovalCountHaptic(state.removalCount, haptics);
  useRemovalCountSound(state.removalCount, sound);
  const reportedRef = useRef(false);

  // Removal state is deliberately scoped to this mounted puzzle session. A new
  // puzzle remounts the session via its `ordinal:puzzle.id` key, so the count
  // starts at zero without touching the shared game reducer.
  const removalSessionRef = useRef<RemovalSession>(createRemovalSession());
  const aliveRef = useRef(true);
  const commitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [removalEffect, setRemovalEffect] = useState<RemovalEffect | null>(null);

  const updateBoard = useCallback((nextState: GameState) => {
    stateRef.current = nextState;
    setState(nextState);
  }, []);

  const clearCommitTimer = useCallback(() => {
    if (commitTimerRef.current !== null) {
      clearTimeout(commitTimerRef.current);
      commitTimerRef.current = null;
    }
  }, []);

  /**
   * Commits the pending removal only after the animation has finished (or the
   * safety timer fires). The id check rejects stale completion callbacks, and
   * the reducer result is verified before the session count is incremented.
   */
  const commitRemoval = useCallback(
    (id: number) => {
      if (!aliveRef.current) {
        return;
      }

      clearCommitTimer();
      const session = removalSessionRef.current;
      const pending = session.pending;
      if (pending === null || pending.id !== id) {
        return;
      }

      const previous = stateRef.current;
      const next = gameReducer(previous, { type: 'tapCell', coord: pending.coord });
      const completion = completeRemoval(session, id, previous, next);
      removalSessionRef.current = completion.session;
      setRemovalEffect((current) => (current !== null && current.id === id ? null : current));

      if (completion.removed) {
        updateBoard(next);
      }
      reportCommittedRemoval(completion, onRemovalCountChange);
    },
    [clearCommitTimer, onRemovalCountChange, updateBoard],
  );

  const handleRemovalEffectFinished = useCallback(
    (id: number) => {
      commitRemoval(id);
    },
    [commitRemoval],
  );

  useEffect(() => {
    aliveRef.current = true;

    return () => {
      aliveRef.current = false;
      if (commitTimerRef.current !== null) {
        clearTimeout(commitTimerRef.current);
        commitTimerRef.current = null;
      }
      removalSessionRef.current = cancelRemoval(removalSessionRef.current);
    };
  }, []);

  /**
   * Reports a board that has just become solved. A rejected solve (the run is
   * no longer playing) rolls the board back to `previousState`.
   */
  const reportSolve = (previousState: GameState, solvedState: GameState) => {
    reportedRef.current = true;
    placementFeedback.flushPending(solvedState);
    const accepted = onSolved(
      ordinal,
      solvedState.placed.length,
      removalSessionRef.current.removalCount,
    );
    if (accepted) {
      // One distinct completion sound per genuinely accepted puzzle solve. A
      // rejected solve is rolled back below and stays silent.
      sound.endlessCompletion();
      return;
    }

    reportedRef.current = false;
    updateBoard(previousState);
  };

  const handlePlaceRect = (rect: Rect) => {
    if (reportedRef.current || removalSessionRef.current.pending !== null) {
      return;
    }

    const previousState = stateRef.current;
    placementFeedback.registerAttempt(rect);
    const transition = applyBoardPlacement(previousState, rect);
    updateBoard(transition.state);
    if (transition.justWon) {
      reportSolve(previousState, transition.state);
    }
  };

  /**
   * Undo and redo are instant. A move that takes a rectangle off the board
   * counts as a committed removal for the run's penalty, like a tap removal.
   */
  const handleHistory = (type: 'undo' | 'redo') => {
    if (reportedRef.current || removalSessionRef.current.pending !== null) {
      return;
    }

    const previousState = stateRef.current;
    const next = gameReducer(previousState, { type });
    if (next === previousState) {
      return;
    }

    updateBoard(next);
    if (next.removalCount > previousState.removalCount) {
      const session = removalSessionRef.current;
      removalSessionRef.current = { ...session, removalCount: session.removalCount + 1 };
      onRemovalCountChange?.(removalSessionRef.current.removalCount);
    }
    if (!previousState.won && next.won) {
      reportSolve(previousState, next);
    }
  };

  const handleTapCell = (coord: Coord) => {
    if (reportedRef.current || removalSessionRef.current.pending !== null) {
      return;
    }

    const started = startRemoval(removalSessionRef.current, stateRef.current.placed, coord);
    if (started.pending === null) {
      // Empty or clue-only cell: no rectangle to remove, so no penalty.
      updateBoard(gameReducer(stateRef.current, { type: 'tapCell', coord }));
      return;
    }

    removalSessionRef.current = started.session;
    const pending: PendingRemoval = started.pending;

    setRemovalEffect({ id: pending.id, rect: pending.rect });

    // The board reports animation completion; this timer is only a fallback so
    // a dropped animation callback can never leave the board permanently
    // blocked or lose a legitimate removal.
    clearCommitTimer();
    commitTimerRef.current = setTimeout(() => {
      commitTimerRef.current = null;
      commitRemoval(pending.id);
    }, REMOVAL_FEEDBACK_MS + REMOVAL_FALLBACK_GRACE_MS);
  };

  const entranceKey = boardEntranceKey ?? `${ordinal}:${puzzle.id}`;

  return (
    <View style={styles.container}>
      <Board
        puzzle={state.puzzle}
        placed={state.placed}
        boardSize={boardSize}
        placementEffects={placementFeedback.effects}
        onPlacementEffectFinished={placementFeedback.removeEffect}
        removalEffect={removalEffect}
        onRemovalEffectFinished={handleRemovalEffectFinished}
        interactionDisabled={removalEffect !== null}
        entranceKey={entranceKey}
        onPlaceRect={handlePlaceRect}
        onTapCell={handleTapCell}
      />
      <UndoRedoControls
        canUndo={removalEffect === null && !state.won && canUndo(state)}
        canRedo={removalEffect === null && !state.won && canRedo(state)}
        onUndo={() => handleHistory('undo')}
        onRedo={() => handleHistory('redo')}
        testIDPrefix="endless"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: spacing.md,
  },
});
