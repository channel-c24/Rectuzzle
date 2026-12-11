import { createEndlessRun, endlessReducer, type EndlessRunState } from '../../src/state/endlessRun';
import type { KeyValueStorage } from '../../src/storage/keyValue';
import {
  SUSPENDED_ENDLESS_RUN_KEY,
  SUSPENDED_ENDLESS_RUN_VERSION,
  clearSuspendedEndlessRun,
  isSuspendedRunCandidate,
  loadSuspendedEndlessRun,
  parseSuspendedEndlessRun,
  saveSuspendedEndlessRun,
  serializeSuspendedEndlessRun,
} from '../../src/storage/suspendedEndlessRun';

const SEED = 123;
const START_MS = 1_000_000;

function playingRun(): EndlessRunState {
  return createEndlessRun(SEED, START_MS);
}

function solvedRun(): EndlessRunState {
  const run = playingRun();
  return endlessReducer(run, {
    type: 'solve',
    ordinal: 0,
    nowMs: START_MS + 1_000,
    rectCount: run.puzzle.solution.length,
    removalCount: 0,
  });
}

function serializedObject(): Record<string, unknown> {
  return JSON.parse(serializeSuspendedEndlessRun(solvedRun())) as Record<string, unknown>;
}

function rawWith(mutate: (record: Record<string, unknown>) => void): string {
  const record = serializedObject();
  mutate(record);
  return JSON.stringify(record);
}

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Expected an object.');
  }
  return value as Record<string, unknown>;
}

function runRecord(record: Record<string, unknown>): Record<string, unknown> {
  return asRecord(record.run);
}

class MemoryStorage implements KeyValueStorage {
  readonly values = new Map<string, string>();
  readonly writes: { key: string; value: string }[] = [];
  readonly removals: string[] = [];
  readError: Error | null = null;

  constructor(initial?: Record<string, string>) {
    for (const [key, value] of Object.entries(initial ?? {})) {
      this.values.set(key, value);
    }
  }

  async getItem(key: string): Promise<string | null> {
    if (this.readError !== null) {
      throw this.readError;
    }
    return this.values.get(key) ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    this.writes.push({ key, value });
    this.values.set(key, value);
  }

  async removeItem(key: string): Promise<void> {
    this.removals.push(key);
    this.values.delete(key);
  }
}

describe('suspended Endless run candidate', () => {
  it('accepts a solved, paused, awaiting-next run', () => {
    expect(isSuspendedRunCandidate(solvedRun())).toBe(true);
  });

  it('rejects an active unpaused run', () => {
    expect(isSuspendedRunCandidate(playingRun())).toBe(false);
  });

  it('rejects a paused run that has not been awarded', () => {
    const paused = endlessReducer(playingRun(), { type: 'pause', nowMs: START_MS + 10 });
    expect(isSuspendedRunCandidate(paused)).toBe(false);
  });

  it('rejects a finished run', () => {
    const finished = endlessReducer(playingRun(), { type: 'quit', nowMs: START_MS + 10 });
    expect(isSuspendedRunCandidate(finished)).toBe(false);
  });
});

describe('serializeSuspendedEndlessRun', () => {
  it('round-trips the exact awaiting-next run state', () => {
    const original = solvedRun();
    const raw = serializeSuspendedEndlessRun(original);
    const restored = parseSuspendedEndlessRun(raw);

    expect(restored).toEqual(original);
  });

  it('writes the versioned schema under the run property', () => {
    const record = serializedObject();

    expect(record.version).toBe(SUSPENDED_ENDLESS_RUN_VERSION);
    expect(Object.keys(runRecord(record)).sort()).toEqual(
      [
        'adContinuesUsed',
        'awardedOrdinal',
        'completedCount',
        'currentRemovalCount',
        'deadlineMs',
        'lastScore',
        'ordinal',
        'pausedAtMs',
        'puzzle',
        'score',
        'seed',
        'timeLimitMs',
      ].sort(),
    );
  });

  it('rejects an active unpaused run', () => {
    expect(() => serializeSuspendedEndlessRun(playingRun())).toThrow(TypeError);
  });

  it('rejects a paused run that is not awaiting Next', () => {
    const paused = endlessReducer(playingRun(), { type: 'pause', nowMs: START_MS + 10 });
    expect(() => serializeSuspendedEndlessRun(paused)).toThrow(TypeError);
  });

  it('rejects a finished run', () => {
    const finished = endlessReducer(playingRun(), { type: 'quit', nowMs: START_MS + 10 });
    expect(() => serializeSuspendedEndlessRun(finished)).toThrow(TypeError);
  });
});

describe('parseSuspendedEndlessRun validation', () => {
  it('rejects a missing record', () => {
    expect(parseSuspendedEndlessRun(null)).toBeNull();
  });

  it('rejects malformed JSON', () => {
    expect(parseSuspendedEndlessRun('{')).toBeNull();
    expect(parseSuspendedEndlessRun('null')).toBeNull();
    expect(parseSuspendedEndlessRun('[]')).toBeNull();
  });

  it('rejects an unknown record version', () => {
    expect(
      parseSuspendedEndlessRun(
        rawWith((record) => {
          record.version = SUSPENDED_ENDLESS_RUN_VERSION + 1;
        }),
      ),
    ).toBeNull();
  });

  it('rejects a missing run object', () => {
    expect(
      parseSuspendedEndlessRun(
        rawWith((record) => {
          record.run = null;
        }),
      ),
    ).toBeNull();
  });

  it.each([
    ['a negative score', 'score', -1],
    ['a fractional score', 'score', 12.5],
    ['a negative ordinal', 'ordinal', -1],
    ['a fractional ordinal', 'ordinal', 0.5],
    ['a zero completed count', 'completedCount', 0],
    ['a negative completed count', 'completedCount', -1],
    ['a missing paused timestamp', 'pausedAtMs', null],
    ['a non-integer paused timestamp', 'pausedAtMs', 1.5],
    ['an out-of-range seed', 'seed', 0x1_0000_0000],
    ['a negative time limit', 'timeLimitMs', -1],
    ['a zero time limit', 'timeLimitMs', 0],
  ])('rejects %s', (_label, key, value) => {
    expect(
      parseSuspendedEndlessRun(
        rawWith((record) => {
          runRecord(record)[key] = value;
        }),
      ),
    ).toBeNull();
  });

  it('rejects an awarded ordinal that does not match the active ordinal', () => {
    expect(
      parseSuspendedEndlessRun(
        rawWith((record) => {
          runRecord(record).awardedOrdinal = 1;
        }),
      ),
    ).toBeNull();
  });

  it('rejects a deadline at or before the paused timestamp', () => {
    expect(
      parseSuspendedEndlessRun(
        rawWith((record) => {
          const run = runRecord(record);
          run.deadlineMs = run.pausedAtMs;
        }),
      ),
    ).toBeNull();
  });

  it('rejects a missing or malformed last score', () => {
    expect(
      parseSuspendedEndlessRun(
        rawWith((record) => {
          runRecord(record).lastScore = null;
        }),
      ),
    ).toBeNull();

    expect(
      parseSuspendedEndlessRun(
        rawWith((record) => {
          const lastScore = asRecord(runRecord(record).lastScore);
          lastScore.speedBonus = -1;
        }),
      ),
    ).toBeNull();
  });

  it('rejects a puzzle that does not match the ladder selection for the ordinal and seed', () => {
    expect(
      parseSuspendedEndlessRun(
        rawWith((record) => {
          const puzzle = asRecord(runRecord(record).puzzle);
          puzzle.id = 'not-a-real-puzzle';
        }),
      ),
    ).toBeNull();
  });

  it('rejects a structurally invalid puzzle definition', () => {
    expect(
      parseSuspendedEndlessRun(
        rawWith((record) => {
          const puzzle = asRecord(runRecord(record).puzzle);
          puzzle.solution = [];
        }),
      ),
    ).toBeNull();
  });

  it('rejects a time limit that does not match the puzzle difficulty', () => {
    expect(
      parseSuspendedEndlessRun(
        rawWith((record) => {
          runRecord(record).timeLimitMs = Number(runRecord(record).timeLimitMs) + 1;
        }),
      ),
    ).toBeNull();
  });
});

describe('suspended run storage helpers', () => {
  it('reports a missing record', async () => {
    await expect(loadSuspendedEndlessRun(new MemoryStorage())).resolves.toEqual({
      status: 'missing',
    });
  });

  it('loads a valid record', async () => {
    const original = solvedRun();
    const storage = new MemoryStorage({
      [SUSPENDED_ENDLESS_RUN_KEY]: serializeSuspendedEndlessRun(original),
    });

    await expect(loadSuspendedEndlessRun(storage)).resolves.toEqual({
      status: 'loaded',
      run: original,
    });
  });

  it('reports an invalid record together with its raw value', async () => {
    const storage = new MemoryStorage({ [SUSPENDED_ENDLESS_RUN_KEY]: '{"version":1}' });

    await expect(loadSuspendedEndlessRun(storage)).resolves.toEqual({
      status: 'invalid',
      raw: '{"version":1}',
    });
  });

  it('reports a read failure without throwing', async () => {
    const storage = new MemoryStorage();
    storage.readError = new Error('read failed');

    await expect(loadSuspendedEndlessRun(storage)).resolves.toEqual({ status: 'error' });
  });

  it('saves and clears through the key-value storage contract', async () => {
    const storage = new MemoryStorage();
    const run = solvedRun();

    await saveSuspendedEndlessRun(storage, run);
    expect(storage.values.get(SUSPENDED_ENDLESS_RUN_KEY)).toBe(
      serializeSuspendedEndlessRun(run),
    );

    await clearSuspendedEndlessRun(storage);
    expect(storage.values.has(SUSPENDED_ENDLESS_RUN_KEY)).toBe(false);
    expect(storage.removals).toEqual([SUSPENDED_ENDLESS_RUN_KEY]);
  });

  it('does not write when the run is not suspendable', async () => {
    const storage = new MemoryStorage();

    await expect(saveSuspendedEndlessRun(storage, playingRun())).rejects.toThrow(TypeError);
    expect(storage.writes).toEqual([]);
    expect(storage.values.has(SUSPENDED_ENDLESS_RUN_KEY)).toBe(false);
  });
});
