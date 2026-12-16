import type { Coord, Puzzle, Rect } from '../domain/types';
import { rectsEqual, rectsOverlap, rectsShareEdge } from '../domain/geometry';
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
}

export type GameAction =
  | { readonly type: 'placeRect'; readonly rect: Rect }
  | { readonly type: 'tapCell'; readonly coord: Coord }
  | { readonly type: 'restart' }
  | { readonly type: 'restartWithRemovalPenalty' }
  /**
   * Places a hinted solution rectangle. Wrong rectangles in its way are taken
   * off first; those are not the player's removals, so they never cost stars.
   */
  | { readonly type: 'applyHint'; readonly rect: Rect };

export function createInitialState(puzzle: Puzzle): GameState {
  return {
    puzzle,
    placed: [],
    feedback: { kind: 'info', key: 'feedback.dragHint' },
    won: false,
    removalCount: 0,
    audibleRemovalCount: 0,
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

      const placed = [
        ...state.placed,
        { rect: action.rect, colorIndex: chooseColorIndex(state.placed, action.rect) },
      ];
      const won = validatePartition(state.puzzle, [...existing, action.rect]).valid;
      return {
        ...state,
        placed,
        won,
        feedback: won
          ? { kind: 'success', key: 'feedback.solved' }
          : { kind: 'success', key: 'feedback.placed' },
      };
    }

    case 'applyHint': {
      if (state.won) {
        return state;
      }
      const kept = state.placed.filter(
        (entry) => rectsEqual(entry.rect, action.rect) || !rectsOverlap(entry.rect, action.rect),
      );
      if (kept.some((entry) => rectsEqual(entry.rect, action.rect))) {
        return state;
      }
      const placed = [
        ...kept,
        { rect: action.rect, colorIndex: chooseColorIndex(kept, action.rect) },
      ];
      const won = validatePartition(
        state.puzzle,
        placed.map((entry) => entry.rect),
      ).valid;
      return {
        ...state,
        placed,
        won,
        feedback: won
          ? { kind: 'success', key: 'feedback.solved' }
          : { kind: 'success', key: 'feedback.hintPlaced' },
      };
    }

    case 'tapCell': {
      const target = state.placed.find((entry) => containsCell(entry.rect, action.coord));
      if (!target) {
        return state;
      }

      const placed = state.placed.filter((entry) => !rectsEqual(entry.rect, target.rect));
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
      };
    }
  }
}
