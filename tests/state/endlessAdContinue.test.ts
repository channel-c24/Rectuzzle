import { MAX_AD_CONTINUES_PER_RUN } from '../../src/ads/adConfig';
import { endlessPuzzleAt } from '../../src/data/endlessLadder';
import {
  canContinueWithAd,
  createEndlessRun,
  endlessReducer,
  type EndlessRunState,
} from '../../src/state/endlessRun';

const SEED = 77;
const START = 1_000;

function timedOut(run: EndlessRunState): EndlessRunState {
  return endlessReducer(run, { type: 'tick', nowMs: run.deadlineMs + 1 });
}

describe('rewarded continue after a timeout', () => {
  it('allows three continues per run by default', () => {
    expect(MAX_AD_CONTINUES_PER_RUN).toBe(3);
  });

  it('starts the NEXT puzzle with a full timer and keeps the score', () => {
    const run = createEndlessRun(SEED, START);
    const solved = endlessReducer(run, {
      type: 'solve',
      ordinal: 0,
      nowMs: START + 500,
      rectCount: run.puzzle.solution.length,
      removalCount: 0,
    });
    const second = endlessReducer(solved, { type: 'next', nowMs: START + 600 });
    const ended = timedOut(second);
    expect(ended.phase).toBe('finished');
    expect(canContinueWithAd(ended)).toBe(true);

    const continueAt = ended.deadlineMs + 30_000;
    const continued = endlessReducer(ended, { type: 'continueAfterAd', nowMs: continueAt });

    expect(continued.phase).toBe('playing');
    expect(continued.endReason).toBeNull();
    expect(continued.ordinal).toBe(2);
    expect(continued.puzzle.id).toBe(endlessPuzzleAt(2, ended.seed).id);
    expect(continued.deadlineMs).toBe(continueAt + continued.timeLimitMs);
    expect(continued.pausedAtMs).toBeNull();
    expect(continued.score).toBe(ended.score);
    expect(continued.completedCount).toBe(ended.completedCount);
    expect(continued.adContinuesUsed).toBe(1);
  });

  it('stops offering continues once the limit is used', () => {
    let run = createEndlessRun(SEED, START);
    for (let used = 0; used < MAX_AD_CONTINUES_PER_RUN; used += 1) {
      run = timedOut(run);
      expect(canContinueWithAd(run)).toBe(true);
      run = endlessReducer(run, { type: 'continueAfterAd', nowMs: run.deadlineMs + 10 });
      expect(run.phase).toBe('playing');
    }
    const last = timedOut(run);
    expect(last.adContinuesUsed).toBe(MAX_AD_CONTINUES_PER_RUN);
    expect(canContinueWithAd(last)).toBe(false);
    expect(endlessReducer(last, { type: 'continueAfterAd', nowMs: last.deadlineMs + 10 })).toBe(
      last,
    );
  });

  it('never continues a quit run or a run that is still playing', () => {
    const run = createEndlessRun(SEED, START);
    const quit = endlessReducer(run, { type: 'quit', nowMs: START + 10 });
    expect(canContinueWithAd(quit)).toBe(false);
    expect(endlessReducer(quit, { type: 'continueAfterAd', nowMs: START + 20 })).toBe(quit);
    expect(endlessReducer(run, { type: 'continueAfterAd', nowMs: START + 20 })).toBe(run);
    expect(canContinueWithAd(null)).toBe(false);
  });
});
