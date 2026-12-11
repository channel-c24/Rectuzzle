import type { KeyValueStorage } from '../../src/storage/keyValue';
import {
  PERSONAL_BEST_KEY,
  PERSONAL_BEST_VERSION,
  clearPersonalBest,
  loadPersonalBest,
  mergePersonalBest,
  parsePersonalBest,
  recordPersonalBest,
  recordPersonalBestOutcome,
  savePersonalBest,
  serializePersonalBest,
} from '../../src/storage/personalBest';

class MemoryStorage implements KeyValueStorage {
  readonly values = new Map<string, string>();
  readonly reads: string[] = [];
  readonly writes: Array<{ key: string; value: string }> = [];

  constructor(initial?: Record<string, string>) {
    for (const [key, value] of Object.entries(initial ?? {})) {
      this.values.set(key, value);
    }
  }

  async getItem(key: string): Promise<string | null> {
    this.reads.push(key);
    return this.values.get(key) ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    this.writes.push({ key, value });
    this.values.set(key, value);
  }

  async removeItem(key: string): Promise<void> {
    this.values.delete(key);
  }
}

const EMPTY = { bestScore: 0 };

function storedRecord(bestScore: unknown, version: unknown = PERSONAL_BEST_VERSION): string {
  return JSON.stringify({ version, bestScore });
}

describe('personal-best constants', () => {
  it('uses the versioned endless key', () => {
    expect(PERSONAL_BEST_KEY).toBe('rectpuzzle.endless.personalBest.v1');
    expect(PERSONAL_BEST_VERSION).toBe(1);
  });
});

describe('parsePersonalBest', () => {
  it('defaults to zero for missing data', () => {
    expect(parsePersonalBest(null)).toEqual(EMPTY);
  });

  it('defaults to zero for corrupt JSON and non-object JSON', () => {
    for (const raw of ['', '{', 'not json', '{"version":1,', 'null', '[]', '42', '"score"']) {
      expect(parsePersonalBest(raw)).toEqual(EMPTY);
    }
  });

  it('defaults to zero for unsupported versions and missing fields', () => {
    const rawRecords = [
      '{}',
      storedRecord(100, 0),
      storedRecord(100, 2),
      storedRecord(100, '1'),
      storedRecord(100, null),
      JSON.stringify({ bestScore: 100 }),
      JSON.stringify({ version: PERSONAL_BEST_VERSION }),
    ];
    for (const raw of rawRecords) {
      expect(parsePersonalBest(raw)).toEqual(EMPTY);
    }
  });

  it('defaults to zero for invalid score types and values', () => {
    const invalidScores: unknown[] = [-1, 1.5, '100', true, null, {}, []];
    for (const score of invalidScores) {
      expect(parsePersonalBest(storedRecord(score))).toEqual(EMPTY);
    }
    expect(parsePersonalBest('{"version":1,"bestScore":1e999}')).toEqual(EMPTY);
    expect(parsePersonalBest('{"version":1,"bestScore":-1e999}')).toEqual(EMPTY);
  });

  it('accepts a valid record and ignores unrelated fields', () => {
    expect(parsePersonalBest(storedRecord(1234))).toEqual({ bestScore: 1234 });
    expect(parsePersonalBest(storedRecord(0))).toEqual({ bestScore: 0 });
    expect(parsePersonalBest(storedRecord(7, 1))).toEqual({ bestScore: 7 });
    expect(parsePersonalBest('{"version":1,"bestScore":7,"extra":true}')).toEqual({
      bestScore: 7,
    });
  });
});

describe('serializePersonalBest', () => {
  it('writes the versioned schema', () => {
    expect(serializePersonalBest({ bestScore: 1234 })).toBe(
      '{"version":1,"bestScore":1234}',
    );
  });

  it('round-trips through parsing', () => {
    for (const bestScore of [0, 1, 900, 123_456]) {
      expect(parsePersonalBest(serializePersonalBest({ bestScore }))).toEqual({ bestScore });
    }
  });

  it('rejects invalid scores instead of writing a corrupt record', () => {
    for (const bestScore of [-1, 1.5, NaN, Infinity, -Infinity]) {
      expect(() => serializePersonalBest({ bestScore })).toThrow(TypeError);
    }
  });
});

describe('mergePersonalBest', () => {
  it('keeps the higher existing score', () => {
    expect(mergePersonalBest({ bestScore: 1000 }, 500)).toEqual({ bestScore: 1000 });
  });

  it('keeps an equal score unchanged', () => {
    expect(mergePersonalBest({ bestScore: 1000 }, 1000)).toEqual({ bestScore: 1000 });
  });

  it('replaces the record with a higher score', () => {
    expect(mergePersonalBest({ bestScore: 1000 }, 1500)).toEqual({ bestScore: 1500 });
  });

  it('does not mutate the current record', () => {
    const current = { bestScore: 1000 };
    mergePersonalBest(current, 1500);
    expect(current.bestScore).toBe(1000);
  });

  it('ignores invalid candidate scores', () => {
    const invalidScores: unknown[] = [-1, 1.5, NaN, Infinity, -Infinity, '1500', null];
    for (const runScore of invalidScores) {
      expect(mergePersonalBest({ bestScore: 1000 }, runScore as number)).toEqual({
        bestScore: 1000,
      });
    }
  });

  it('treats an invalid current score as zero', () => {
    expect(mergePersonalBest({ bestScore: NaN }, 50)).toEqual({ bestScore: 50 });
  });
});

describe('loadPersonalBest and savePersonalBest', () => {
  it('loads a valid stored record', async () => {
    const storage = new MemoryStorage({ [PERSONAL_BEST_KEY]: storedRecord(900) });
    await expect(loadPersonalBest(storage)).resolves.toEqual({ bestScore: 900 });
    expect(storage.reads).toEqual([PERSONAL_BEST_KEY]);
  });

  it('loads the default when the key is missing', async () => {
    await expect(loadPersonalBest(new MemoryStorage())).resolves.toEqual(EMPTY);
  });

  it('saves the versioned record through the interface', async () => {
    const storage = new MemoryStorage();
    await savePersonalBest(storage, { bestScore: 900 });

    expect(storage.writes).toEqual([
      { key: PERSONAL_BEST_KEY, value: '{"version":1,"bestScore":900}' },
    ]);
    await expect(loadPersonalBest(storage)).resolves.toEqual({ bestScore: 900 });
  });

  it('does not write invalid scores', async () => {
    const storage = new MemoryStorage();
    for (const bestScore of [-1, 1.5, NaN, Infinity]) {
      await expect(savePersonalBest(storage, { bestScore })).rejects.toThrow(TypeError);
    }
    expect(storage.writes).toHaveLength(0);
  });

  it('propagates read and write failures', async () => {
    const readFailure: KeyValueStorage = {
      getItem: async () => {
        throw new Error('read failed');
      },
      setItem: async () => undefined,
      removeItem: async () => undefined,
    };
    await expect(loadPersonalBest(readFailure)).rejects.toThrow('read failed');

    const writeFailure: KeyValueStorage = {
      getItem: async () => null,
      setItem: async () => {
        throw new Error('write failed');
      },
      removeItem: async () => undefined,
    };
    await expect(savePersonalBest(writeFailure, { bestScore: 10 })).rejects.toThrow(
      'write failed',
    );
  });
});

describe('clearPersonalBest', () => {
  it('removes the stored record and only that key', async () => {
    const storage = new MemoryStorage({
      [PERSONAL_BEST_KEY]: storedRecord(900),
      'unrelated.key': 'kept',
    });

    await clearPersonalBest(storage);

    expect(storage.values.has(PERSONAL_BEST_KEY)).toBe(false);
    expect(storage.values.get('unrelated.key')).toBe('kept');
    await expect(loadPersonalBest(storage)).resolves.toEqual(EMPTY);
  });

  it('is idempotent when no record exists', async () => {
    const storage = new MemoryStorage({ 'unrelated.key': 'kept' });

    await expect(clearPersonalBest(storage)).resolves.toBeUndefined();
    expect(storage.values.get('unrelated.key')).toBe('kept');
  });

  it('propagates removal failures', async () => {
    const storage: KeyValueStorage = {
      getItem: async () => null,
      setItem: async () => undefined,
      removeItem: async () => {
        throw new Error('remove failed');
      },
    };

    await expect(clearPersonalBest(storage)).rejects.toThrow('remove failed');
  });
});

describe('recordPersonalBest', () => {
  it('writes only when the run improves the record', async () => {
    const storage = new MemoryStorage({ [PERSONAL_BEST_KEY]: storedRecord(1000) });
    await expect(recordPersonalBest(storage, 1500)).resolves.toEqual({ bestScore: 1500 });

    expect(storage.writes).toEqual([
      { key: PERSONAL_BEST_KEY, value: '{"version":1,"bestScore":1500}' },
    ]);
    await expect(loadPersonalBest(storage)).resolves.toEqual({ bestScore: 1500 });
  });

  it('does not write for lower, equal, or invalid run scores', async () => {
    for (const runScore of [1000, 500, 0, -1, 1.5, NaN, Infinity, -Infinity]) {
      const storage = new MemoryStorage({ [PERSONAL_BEST_KEY]: storedRecord(1000) });
      await expect(recordPersonalBest(storage, runScore)).resolves.toEqual({ bestScore: 1000 });
      expect(storage.writes).toHaveLength(0);
    }
  });

  it('does not write a zero score when no record exists', async () => {
    const storage = new MemoryStorage();
    await expect(recordPersonalBest(storage, 0)).resolves.toEqual(EMPTY);
    expect(storage.writes).toHaveLength(0);
  });

  it('replaces a corrupt record with a valid improvement', async () => {
    const storage = new MemoryStorage({ [PERSONAL_BEST_KEY]: 'not json' });
    await expect(recordPersonalBest(storage, 250)).resolves.toEqual({ bestScore: 250 });
    expect(storage.writes).toHaveLength(1);
    await expect(loadPersonalBest(storage)).resolves.toEqual({ bestScore: 250 });
  });

  it('propagates read failures without writing', async () => {
    const writes: string[] = [];
    const storage: KeyValueStorage = {
      getItem: async () => {
        throw new Error('read failed');
      },
      setItem: async (key) => {
        writes.push(key);
      },
      removeItem: async () => undefined,
    };

    await expect(recordPersonalBest(storage, 500)).rejects.toThrow('read failed');
    expect(writes).toHaveLength(0);
  });

  it('propagates write failures for improvements', async () => {
    const storage: KeyValueStorage = {
      getItem: async () => null,
      setItem: async () => {
        throw new Error('write failed');
      },
      removeItem: async () => undefined,
    };

    await expect(recordPersonalBest(storage, 500)).rejects.toThrow('write failed');
  });
});

describe('recordPersonalBestOutcome', () => {
  it('confirms a strict improvement only after writing it', async () => {
    const storage = new MemoryStorage({ [PERSONAL_BEST_KEY]: storedRecord(1000) });

    await expect(recordPersonalBestOutcome(storage, 1500)).resolves.toEqual({
      personalBest: { bestScore: 1500 },
      isNewBest: true,
    });
    expect(storage.writes).toEqual([
      { key: PERSONAL_BEST_KEY, value: '{"version":1,"bestScore":1500}' },
    ]);
  });

  it('does not write or confirm equal, lower, zero, or invalid scores', async () => {
    const runScores = [1000, 500, 0, -1, 1.5, NaN, Infinity, -Infinity, '1000' as unknown as number];

    for (const runScore of runScores) {
      const storage = new MemoryStorage({ [PERSONAL_BEST_KEY]: storedRecord(1000) });
      await expect(recordPersonalBestOutcome(storage, runScore)).resolves.toEqual({
        personalBest: { bestScore: 1000 },
        isNewBest: false,
      });
      expect(storage.writes).toHaveLength(0);
    }
  });

  it('does not write or confirm a zero score when no record exists', async () => {
    const storage = new MemoryStorage();

    await expect(recordPersonalBestOutcome(storage, 0)).resolves.toEqual({
      personalBest: EMPTY,
      isNewBest: false,
    });
    expect(storage.writes).toHaveLength(0);
  });

  it('replaces a corrupt record and confirms the valid improvement', async () => {
    const storage = new MemoryStorage({ [PERSONAL_BEST_KEY]: 'not json' });

    await expect(recordPersonalBestOutcome(storage, 250)).resolves.toEqual({
      personalBest: { bestScore: 250 },
      isNewBest: true,
    });
    expect(storage.writes).toHaveLength(1);
    await expect(loadPersonalBest(storage)).resolves.toEqual({ bestScore: 250 });
  });

  it('propagates read failures without writing or confirming a best', async () => {
    const writes: string[] = [];
    const storage: KeyValueStorage = {
      getItem: async () => {
        throw new Error('read failed');
      },
      setItem: async (key) => {
        writes.push(key);
      },
      removeItem: async () => undefined,
    };

    await expect(recordPersonalBestOutcome(storage, 500)).rejects.toThrow('read failed');
    expect(writes).toHaveLength(0);
  });

  it('propagates write failures without confirming a best', async () => {
    const storage: KeyValueStorage = {
      getItem: async () => null,
      setItem: async () => {
        throw new Error('write failed');
      },
      removeItem: async () => undefined,
    };

    await expect(recordPersonalBestOutcome(storage, 500)).rejects.toThrow('write failed');
  });
});

describe('Classic isolation', () => {
  it('only touches the endless personal-best key', async () => {
    expect(PERSONAL_BEST_KEY).not.toContain('classic');
    expect(PERSONAL_BEST_KEY).not.toContain('progress');

    const storage = new MemoryStorage();
    await recordPersonalBest(storage, 42);
    expect([...storage.values.keys()]).toEqual([PERSONAL_BEST_KEY]);
  });
});
