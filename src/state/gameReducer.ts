import type { Coord, Puzzle, Rect } from '../domain/types';
import { rectsEqual, rectsShareEdge } from '../domain/geometry';
import {
  containsCell,
  validateMove,
  validatePartition,
  type ValidationErrorCode,
} from '../domain/rules';
import type { TranslationKey, TranslationParams } from '../i18n';
import { PALETTE_SIZE } from '../palette';
import { pickColorIndex } from './colorAssignment';

export type FeedbackKind = 'info' | 'error' | 'success';

/**
 * Reducer feedback is stored as a typed descriptor, never as localized display
 * text. The UI translates it at render time so a language switch updates
 * already-visible feedback immediately.
 */
export type Feedback =
  | {
      readonly kind: 'info' | 'success';
      readonly key: TranslationKey;
      readonly params?: TranslationParams;
    }
  | {
      readonly kind: 'error';
      readonly code: ValidationErrorCode;
      readonly params?: TranslationParams;
    };

export interface PlacedRect {
  readonly rect: Rect;
  readonly colorIndex: number;
}

/**
 * One reversible board move. Undo/redo replay these exactly, so a restored
 * rectangle keeps its original colour.
 */
export interface HistoryEntry {
  readonly kind: 'place' | 'remove';
  readonly entry: PlacedRect;
}

export interface GameState {
  readonly puzzle: Puzzle;
  readonly placed: readonly PlacedRect[];
  readonly feedback: Feedback | null;
  readonly won: boolean;
  readonly removalCount: number;
  /**
   * Committed removals that are eligible for removal sound feedback.
   *
   * Ordinary committed removals increment both counters. A Classic restart
   * penalty increments only `removalCount`, so it still counts toward the star
   * rating and the single removal haptic while staying silent.
   */
  readonly audibleRemovalCount: number;
  /** Moves that `undo` can reverse, oldest first. */
  readonly undoStack: readonly HistoryEntry[];
  /** Moves that `redo` can replay, most recently undone last. */
  readonly redoStack: readonly HistoryEntry[];
}

export type GameAction =
  | { readonly type: 'placeRect'; readonly rect: Rect }
  | { readonly type: 'tapCell'; readonly coord: Coord }
  | { readonly type: 'restart' }
  | { readonly type: 'restartWithRemovalPenalty' }
  | { readonly type: 'undo' }
  | { readonly type: 'redo' };

export function createInitialState(puzzle: Puzzle): GameState {
  return {
    puzzle,
    placed: [],
    feedback: { kind: 'info', key: 'feedback.dragHint' },
    won: false,
    removalCount: 0,
    audibleRemovalCount: 0,
    undoStack: [],
    redoStack: [],
  };
}

export function canUndo(state: GameState): boolean {
  return !state.won && state.undoStack.length > 0;
}

export function canRedo(state: GameState): boolean {
  return !state.won && state.redoStack.length > 0;
}

function withoutRect(placed: readonly PlacedRect[], rect: Rect): readonly PlacedRect[] {
  return placed.filter((entry) => !rectsEqual(entry.rect, rect));
}

/**
 * Applies one history move to the board.
 *
 * Taking a rectangle off the board always counts as a removal, whether it is a
 * tap, an undone placement or a redone removal, so undo can never be used to
 * try rectangles for free. Putting a rectangle back never refunds a removal.
 * Returns `null` when the move no longer fits the board.
 */
function applyHistoryMove(
  state: GameState,
  move: HistoryEntry,
  direction: 'forward' | 'backward',
): GameState | null {
  const adds = (move.kind === 'place') === (direction === 'forward');
  if (adds) {
    const existing = state.placed.map((entry) => entry.rect);
    if (!validateMove(state.puzzle, existing, move.entry.rect).valid) {
      return null;
    }
    const placed = [...state.placed, move.entry];
    const won = validatePartition(state.puzzle, [...existing, move.entry.rect]).valid;
    return {
      ...state,
      placed,
      won,
      feedback: won
        ? { kind: 'success', key: 'feedback.solved' }
        : { kind: 'success', key: 'feedback.placed' },
    };
  }

  if (!state.placed.some((entry) => rectsEqual(entry.rect, move.entry.rect))) {
    return null;
  }
  return {
    ...state,
    placed: withoutRect(state.placed, move.entry.rect),
    won: false,
    removalCount: state.removalCount + 1,
    audibleRemovalCount: state.audibleRemovalCount + 1,
    feedback: { kind: 'info', key: 'feedback.removed' },
  };
}

function chooseColorIndex(placed: readonly PlacedRect[], rect: Rect): number {
  const allColorIndices = placed.map((entry) => entry.colorIndex);
  const adjacentColorIndices = placed
    .filter((entry) => rectsShareEdge(entry.rect, rect))
    .map((entry) => entry.colorIndex);
  return pickColorIndex(allColorIndices, adjacentColorIndices, PALETTE_SIZE);
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'restart':
      return createInitialState(state.puzzle);

    case 'restartWithRemovalPenalty':
      // Classic restart: every rectangle on the board at this instant is a
      // committed removal. Computed atomically from the reducer's own state so
      // the penalty can never be applied twice or from stale UI data. The
      // reset keeps `audibleRemovalCount` at zero, so a restart stays silent.
      return {
        ...createInitialState(state.puzzle),
        removalCount: state.removalCount + state.placed.length,
      };

    case 'undo': {
      if (!canUndo(state)) {
        return state;
      }
      const move = state.undoStack[state.undoStack.length - 1]!;
      const next = applyHistoryMove(state, move, 'backward');
      if (next === null) {
        return state;
      }
      return {
        ...next,
        undoStack: state.undoStack.slice(0, -1),
        redoStack: [...state.redoStack, move],
      };
    }

    case 'redo': {
      if (!canRedo(state)) {
        return state;
      }
      const move = state.redoStack[state.redoStack.length - 1]!;
      const next = applyHistoryMove(state, move, 'forward');
      if (next === null) {
        return state;
      }
      return {
        ...next,
        undoStack: [...state.undoStack, move],
        redoStack: state.redoStack.slice(0, -1),
      };
    }

    case 'placeRect': {
      if (state.won) {
        return state;
      }

      const existing = state.placed.map((entry) => entry.rect);
      const move = validateMove(state.puzzle, existing, action.rect);
      if (!move.valid) {
        const error = move.errors[0]!;
        return {
          ...state,
          feedback: { kind: 'error', code: error.code, params: error.params },
        };
      }

      const entry: PlacedRect = {
        rect: action.rect,
        colorIndex: chooseColorIndex(state.placed, action.rect),
      };
      const placed = [...state.placed, entry];
      const won = validatePartition(state.puzzle, [...existing, action.rect]).valid;
      return {
        ...state,
        placed,
        won,
        feedback: won
          ? { kind: 'success', key: 'feedback.solved' }
          : { kind: 'success', key: 'feedback.placed' },
        undoStack: [...state.undoStack, { kind: 'place', entry }],
        redoStack: [],
      };
    }

    case 'tapCell': {
      const target = state.placed.find((entry) => containsCell(entry.rect, action.coord));
      if (!target) {
        return state;
      }

      const placed = withoutRect(state.placed, target.rect);
      const won = validatePartition(
        state.puzzle,
        placed.map((entry) => entry.rect),
      ).valid;
      return {
        ...state,
        placed,
        won,
        removalCount: state.removalCount + 1,
        audibleRemovalCount: state.audibleRemovalCount + 1,
        feedback: { kind: 'info', key: 'feedback.removed' },
        undoStack: [...state.undoStack, { kind: 'remove', entry: target }],
        redoStack: [],
      };
    }
  }
}
