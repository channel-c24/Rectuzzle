import type { PersonalBest, PersonalBestOutcome } from '../storage/personalBest';

export type BestLoadStatus = 'loading' | 'ready' | 'error';
export type RunSaveStatus = 'idle' | 'saving' | 'saved' | 'save-error';

export interface EndlessResultUiState {
  readonly best: PersonalBest | null;
  readonly bestVersion: number;
  readonly loadStatus: BestLoadStatus;
  readonly loadStatusVersion: number;
  readonly sessionId: number;
  readonly saveStatus: RunSaveStatus;
  readonly isNewBest: boolean;
}

export function createEndlessResultUiState(sessionId: number): EndlessResultUiState {
  return {
    best: null,
    bestVersion: 0,
    loadStatus: 'loading',
    loadStatusVersion: 0,
    sessionId,
    saveStatus: 'idle',
    isNewBest: false,
  };
}

export function beginResultSession(
  state: EndlessResultUiState,
  sessionId: number,
): EndlessResultUiState {
  return {
    ...state,
    sessionId,
    saveStatus: 'idle',
    isNewBest: false,
  };
}

export function beginResultSave(
  state: EndlessResultUiState,
  sessionId: number,
): EndlessResultUiState {
  if (state.sessionId !== sessionId || state.saveStatus !== 'idle') {
    return state;
  }
  return {
    ...state,
    saveStatus: 'saving',
    isNewBest: false,
  };
}

export function applyLoadSuccess(
  state: EndlessResultUiState,
  version: number,
  personalBest: PersonalBest,
): EndlessResultUiState {
  const bestIsFresh = version > state.bestVersion;
  const loadStatusIsFresh = version > state.loadStatusVersion;
  if (!bestIsFresh && !loadStatusIsFresh) {
    return state;
  }

  return {
    ...state,
    best: bestIsFresh ? personalBest : state.best,
    bestVersion: bestIsFresh ? version : state.bestVersion,
    loadStatus: loadStatusIsFresh ? 'ready' : state.loadStatus,
    loadStatusVersion: loadStatusIsFresh ? version : state.loadStatusVersion,
  };
}

export function applyLoadFailure(
  state: EndlessResultUiState,
  version: number,
): EndlessResultUiState {
  if (version <= state.loadStatusVersion) {
    return state;
  }

  return {
    ...state,
    loadStatus: 'error',
    loadStatusVersion: version,
  };
}

export function applySaveSuccess(
  state: EndlessResultUiState,
  sessionId: number,
  version: number,
  outcome: PersonalBestOutcome,
): EndlessResultUiState {
  const bestIsFresh = version > state.bestVersion;
  const loadStatusIsFresh = version > state.loadStatusVersion;
  const withBest =
    bestIsFresh || loadStatusIsFresh
      ? {
          ...state,
          best: bestIsFresh ? outcome.personalBest : state.best,
          bestVersion: bestIsFresh ? version : state.bestVersion,
          loadStatus: loadStatusIsFresh ? 'ready' : state.loadStatus,
          loadStatusVersion: loadStatusIsFresh ? version : state.loadStatusVersion,
        }
      : state;

  if (withBest.sessionId !== sessionId || withBest.saveStatus !== 'saving') {
    return withBest;
  }

  return {
    ...withBest,
    saveStatus: 'saved',
    isNewBest: outcome.isNewBest,
  };
}

export function applySaveFailure(
  state: EndlessResultUiState,
  sessionId: number,
): EndlessResultUiState {
  if (state.sessionId !== sessionId || state.saveStatus !== 'saving') {
    return state;
  }

  return {
    ...state,
    saveStatus: 'save-error',
    isNewBest: false,
  };
}
