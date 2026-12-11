import { createTranslator, DICTIONARIES } from '../../src/i18n';
import { createEndlessRun, endlessReducer } from '../../src/state/endlessRun';
import {
  formatClock,
  formatPersonalBestValue,
  runEndTitle,
  shouldFinalizeRun,
} from '../../src/ui/endlessPresentation';

const t = createTranslator(DICTIONARIES, 'en');

describe('formatClock', () => {
  it('formats zero as 0:00', () => {
    expect(formatClock(0)).toBe('0:00');
  });

  it('rounds positive remainders up to the next whole second', () => {
    expect(formatClock(1)).toBe('0:01');
    expect(formatClock(999)).toBe('0:01');
    expect(formatClock(1_000)).toBe('0:01');
    expect(formatClock(1_001)).toBe('0:02');
    expect(formatClock(Number.MIN_VALUE)).toBe('0:01');
  });

  it('formats minutes and padded seconds', () => {
    expect(formatClock(61_000)).toBe('1:01');
    expect(formatClock(125_000)).toBe('2:05');
  });

  it('clamps negative values to zero', () => {
    expect(formatClock(-1)).toBe('0:00');
    expect(formatClock(-61_000)).toBe('0:00');
  });

  it('handles NaN and infinities safely', () => {
    expect(formatClock(NaN)).toBe('0:00');
    expect(formatClock(Infinity)).toBe('0:00');
    expect(formatClock(-Infinity)).toBe('0:00');
  });

  it('handles non-number runtime values safely', () => {
    const invalidValues = [undefined, null, '1000', {}, []] as unknown as number[];
    for (const value of invalidValues) {
      expect(formatClock(value)).toBe('0:00');
    }
  });

  it('never includes NaN or Infinity in the output', () => {
    const values = [0, 1, 61_000, -1, NaN, Infinity, -Infinity];
    for (const value of values) {
      const clock = formatClock(value);
      expect(clock).not.toContain('NaN');
      expect(clock).not.toContain('Infinity');
    }
  });
});

describe('formatPersonalBestValue', () => {
  it('shows a known best regardless of load status', () => {
    expect(formatPersonalBestValue({ bestScore: 1234 }, 'ready', t)).toBe('1234');
    expect(formatPersonalBestValue({ bestScore: 0 }, 'loading', t)).toBe('0');
    expect(formatPersonalBestValue({ bestScore: 7 }, 'error', t)).toBe('7');
  });

  it('shows a loading placeholder when no best is known', () => {
    expect(formatPersonalBestValue(null, 'loading', t)).toBe('…');
  });

  it('shows unavailable after a load failure when no best is known', () => {
    expect(formatPersonalBestValue(null, 'error', t)).toBe('Unavailable');
  });

  it('shows a neutral placeholder for an unset ready state', () => {
    expect(formatPersonalBestValue(null, 'ready', t)).toBe('—');
  });
});

describe('runEndTitle', () => {
  it('uses the timeout title', () => {
    expect(runEndTitle('timeout', t)).toBe("Time's Up!");
  });

  it('uses the quit title', () => {
    expect(runEndTitle('quit', t)).toBe('Run Ended');
  });
});

describe('shouldFinalizeRun', () => {
  const fresh = createEndlessRun(123, 0);

  it('returns false while playing', () => {
    expect(fresh.phase).toBe('playing');
    expect(shouldFinalizeRun(-1, 0, fresh.phase)).toBe(false);
  });

  it('returns false while paused', () => {
    const paused = endlessReducer(fresh, { type: 'pause', nowMs: 100 });
    expect(paused.pausedAtMs).toBe(100);
    expect(paused.phase).toBe('playing');
    expect(shouldFinalizeRun(-1, 0, paused.phase)).toBe(false);
  });

  it('returns true for the first finished state of a session', () => {
    const finished = endlessReducer(fresh, { type: 'quit', nowMs: 100 });
    expect(finished.phase).toBe('finished');
    expect(shouldFinalizeRun(-1, 0, finished.phase)).toBe(true);
  });

  it('returns false when the same session was already finalized', () => {
    const finished = endlessReducer(fresh, { type: 'quit', nowMs: 100 });
    expect(shouldFinalizeRun(0, 0, finished.phase)).toBe(false);
  });

  it('returns true for a new finished session', () => {
    const finished = endlessReducer(fresh, { type: 'quit', nowMs: 100 });
    expect(shouldFinalizeRun(0, 1, finished.phase)).toBe(true);
  });
});
