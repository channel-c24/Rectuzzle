import {
  applyLoadFailure,
  applyLoadSuccess,
  applySaveFailure,
  applySaveSuccess,
  beginResultSave,
  beginResultSession,
  createEndlessResultUiState,
} from '../../src/ui/endlessResultState';

const BEST_100 = { bestScore: 100 };
const BEST_200 = { bestScore: 200 };

describe('createEndlessResultUiState', () => {
  it('starts with a loading best and an idle session result', () => {
    expect(createEndlessResultUiState(0)).toEqual({
      best: null,
      bestVersion: 0,
      loadStatus: 'loading',
      loadStatusVersion: 0,
      sessionId: 0,
      saveStatus: 'idle',
      isNewBest: false,
    });
  });
});

describe('initial-load transitions', () => {
  it('stores a successful load in the best and load-status fields', () => {
    const loaded = applyLoadSuccess(createEndlessResultUiState(0), 1, BEST_100);

    expect(loaded.best).toEqual(BEST_100);
    expect(loaded.bestVersion).toBe(1);
    expect(loaded.loadStatus).toBe('ready');
    expect(loaded.loadStatusVersion).toBe(1);
  });

  it('records a load failure without inventing a best value', () => {
    const failed = applyLoadFailure(createEndlessResultUiState(0), 1);

    expect(failed.best).toBeNull();
    expect(failed.bestVersion).toBe(0);
    expect(failed.loadStatus).toBe('error');
    expect(failed.loadStatusVersion).toBe(1);
  });

  it('ignores duplicate or older load status updates', () => {
    const loaded = applyLoadSuccess(createEndlessResultUiState(0), 2, BEST_100);

    expect(applyLoadFailure(loaded, 1)).toBe(loaded);
    expect(applyLoadFailure(loaded, 2)).toBe(loaded);
    expect(applyLoadSuccess(loaded, 2, BEST_200)).toBe(loaded);
  });
});

describe('personal-best data freshness', () => {
  it('does not let a delayed initial load overwrite a confirmed save', () => {
    let state = applyLoadSuccess(createEndlessResultUiState(0), 1, BEST_100);
    state = beginResultSave(state, 0);
    state = applySaveSuccess(state, 0, 2, {
      personalBest: BEST_200,
      isNewBest: true,
    });

    const afterDelayedLoad = applyLoadSuccess(state, 1, BEST_100);

    expect(afterDelayedLoad).toBe(state);
    expect(afterDelayedLoad.best).toEqual(BEST_200);
    expect(afterDelayedLoad.isNewBest).toBe(true);
  });

  it('ignores a delayed version-1 load failure after a confirmed version-2 save', () => {
    let state = createEndlessResultUiState(0);
    state = beginResultSave(state, 0);
    state = applySaveSuccess(state, 0, 2, {
      personalBest: BEST_200,
      isNewBest: true,
    });

    const afterStaleFailure = applyLoadFailure(state, 1);

    expect(afterStaleFailure).toBe(state);
    expect(afterStaleFailure.best).toEqual(BEST_200);
    expect(afterStaleFailure.bestVersion).toBe(2);
    expect(afterStaleFailure.loadStatus).toBe('ready');
    expect(afterStaleFailure.loadStatusVersion).toBe(2);
    expect(afterStaleFailure.saveStatus).toBe('saved');
    expect(afterStaleFailure.isNewBest).toBe(true);
  });

  it('does not let a newer load failure erase a confirmed best', () => {
    let state = applyLoadSuccess(createEndlessResultUiState(0), 1, BEST_100);
    state = beginResultSave(state, 0);
    state = applySaveSuccess(state, 0, 2, {
      personalBest: BEST_200,
      isNewBest: true,
    });

    const afterFailure = applyLoadFailure(state, 3);

    expect(afterFailure.best).toEqual(BEST_200);
    expect(afterFailure.bestVersion).toBe(2);
    expect(afterFailure.loadStatus).toBe('error');
    expect(afterFailure.loadStatusVersion).toBe(3);
    expect(afterFailure.saveStatus).toBe('saved');
  });

  it('establishes a confirmed best after an initial-load failure', () => {
    let state = applyLoadFailure(createEndlessResultUiState(0), 1);
    state = beginResultSave(state, 0);
    state = applySaveSuccess(state, 0, 2, {
      personalBest: BEST_200,
      isNewBest: true,
    });

    expect(state.best).toEqual(BEST_200);
    expect(state.loadStatus).toBe('ready');
    expect(state.saveStatus).toBe('saved');
    expect(state.isNewBest).toBe(true);
  });
});

describe('session-specific save transitions', () => {
  it('requires a matching session to begin a save', () => {
    const state = createEndlessResultUiState(1);

    expect(beginResultSave(state, 0)).toBe(state);
    expect(beginResultSave(state, 1).saveStatus).toBe('saving');
  });

  it('does not begin a second save for the same result', () => {
    const state = beginResultSave(createEndlessResultUiState(0), 0);

    expect(beginResultSave(state, 0)).toBe(state);
  });

  it('records success only on the current session result', () => {
    let state = beginResultSave(createEndlessResultUiState(0), 0);
    state = applySaveSuccess(state, 0, 2, {
      personalBest: BEST_200,
      isNewBest: true,
    });

    expect(state.saveStatus).toBe('saved');
    expect(state.isNewBest).toBe(true);
  });

  it('records failure only on the current session result', () => {
    let state = beginResultSave(createEndlessResultUiState(0), 0);
    state = applySaveFailure(state, 0);

    expect(state.saveStatus).toBe('save-error');
    expect(state.isNewBest).toBe(false);
    expect(state.best).toBeNull();
  });

  it('does not create a save failure before a save is attempted', () => {
    const state = createEndlessResultUiState(0);

    expect(applySaveFailure(state, 0)).toBe(state);
  });

  it('ignores a stale success for a newer session result', () => {
    let state = beginResultSave(createEndlessResultUiState(0), 0);
    state = beginResultSession(state, 1);

    const afterStaleSuccess = applySaveSuccess(state, 0, 2, {
      personalBest: BEST_200,
      isNewBest: true,
    });

    expect(afterStaleSuccess.sessionId).toBe(1);
    expect(afterStaleSuccess.saveStatus).toBe('idle');
    expect(afterStaleSuccess.isNewBest).toBe(false);
    expect(afterStaleSuccess.best).toEqual(BEST_200);
  });

  it('ignores a stale failure for a newer session result', () => {
    let state = beginResultSave(createEndlessResultUiState(0), 0);
    state = beginResultSession(state, 1);
    state = beginResultSave(state, 1);

    const afterStaleFailure = applySaveFailure(state, 0);

    expect(afterStaleFailure).toBe(state);
    expect(afterStaleFailure.sessionId).toBe(1);
    expect(afterStaleFailure.saveStatus).toBe('saving');
  });

  it('resets the session result while preserving the confirmed best', () => {
    let state = applyLoadSuccess(createEndlessResultUiState(0), 1, BEST_100);
    state = beginResultSave(state, 0);
    state = applySaveSuccess(state, 0, 2, {
      personalBest: BEST_200,
      isNewBest: true,
    });

    const nextSession = beginResultSession(state, 1);

    expect(nextSession.best).toEqual(BEST_200);
    expect(nextSession.loadStatus).toBe('ready');
    expect(nextSession.sessionId).toBe(1);
    expect(nextSession.saveStatus).toBe('idle');
    expect(nextSession.isNewBest).toBe(false);
  });
});
