import type { KeyValueStorage } from '../../src/storage/keyValue';
import {
  CLASSIC_PROGRESS_BACKUP_KEY,
  CLASSIC_PROGRESS_KEY,
  CLASSIC_PROGRESS_VERSION,
  backupInvalidClassicProgress,
  loadClassicProgress,
  parseClassicProgress,
  saveClassicProgress,
  serializeClassicProgress,
  type ClassicProgressRecord,
} from '../../src/storage/classicProgress';
import type { StarRating } from '../../src/state/starRating';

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

function record(overrides: Partial<ClassicProgressRecord> = {}): ClassicProgressRecord {
  return {
    version: CLASSIC_PROGRESS_VERSION,
    unlockedPuzzleIds: [],
    completedPuzzleIds: [],
    bestStarsByPuzzleId: {},
    ...overrides,
  };
}

function rawRecord(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    version: CLASSIC_PROGRESS_VERSION,
    unlockedPuzzleIds: [],
    completedPuzzleIds: [],
    bestStarsByPuzzleId: {},
    ...overrides,
  });
}

describe('Classic progress constants', () => {
  it('uses versioned main and backup keys', () => {
    expect(CLASSIC_PROGRESS_KEY).toBe('rectpuzzle.classic.progress.v1');
    expect(CLASSIC_PROGRESS_VERSION).toBe(1);
    expect(CLASSIC_PROGRESS_BACKUP_KEY).toBe('rectpuzzle.classic.progress.v1.corrupt');
    expect(CLASSIC_PROGRESS_BACKUP_KEY).toContain(CLASSIC_PROGRESS_KEY);
  });
});

describe('parseClassicProgress', () => {
  it('returns null for missing data', () => {
    expect(parseClassicProgress(null)).toBeNull();
  });

  it('parses all three ID-keyed collections', () => {
    const parsed = parseClassicProgress(
      rawRecord({
        unlockedPuzzleIds: ['4x4-001', '4x4-002'],
        completedPuzzleIds: ['4x4-001'],
        bestStarsByPuzzleId: { '4x4-001': 3, 'legacy-stars': 1 },
      }),
    );

    expect(parsed).toEqual({
      version: 1,
      unlockedPuzzleIds: ['4x4-001', '4x4-002'],
      completedPuzzleIds: ['4x4-001'],
      bestStarsByPuzzleId: { '4x4-001': 3, 'legacy-stars': 1 },
    });
  });

  it('retains unknown IDs in every collection', () => {
    const parsed = parseClassicProgress(
      rawRecord({
        unlockedPuzzleIds: ['legacy-unlocked'],
        completedPuzzleIds: ['legacy-completed'],
        bestStarsByPuzzleId: { 'legacy-stars': 2 },
      }),
    );

    expect(parsed?.unlockedPuzzleIds).toEqual(['legacy-unlocked']);
    expect(parsed?.completedPuzzleIds).toEqual(['legacy-completed']);
    expect(parsed?.bestStarsByPuzzleId).toEqual({ 'legacy-stars': 2 });
  });

  it('dedupes duplicate IDs without reordering the first occurrence', () => {
    const parsed = parseClassicProgress(
      rawRecord({
        unlockedPuzzleIds: ['b', 'a', 'b'],
        completedPuzzleIds: ['a', 'a'],
      }),
    );

    expect(parsed?.unlockedPuzzleIds).toEqual(['b', 'a']);
    expect(parsed?.completedPuzzleIds).toEqual(['a']);
  });

  it('rejects corrupt JSON, non-objects, and unsupported versions', () => {
    for (const raw of [
      '',
      '{',
      'not json',
      'null',
      '[]',
      '42',
      '"record"',
      rawRecord({ version: 0 }),
      rawRecord({ version: 2 }),
      rawRecord({ version: '1' }),
      rawRecord({ version: null }),
    ]) {
      expect(parseClassicProgress(raw)).toBeNull();
    }
  });

  it('rejects malformed ID collections and ID entries', () => {
    const invalidRecords = [
      rawRecord({ unlockedPuzzleIds: '4x4-001' }),
      rawRecord({ unlockedPuzzleIds: {} }),
      rawRecord({ unlockedPuzzleIds: [1] }),
      rawRecord({ unlockedPuzzleIds: [''] }),
      rawRecord({ unlockedPuzzleIds: [null] }),
      rawRecord({ unlockedPuzzleIds: [{ id: '4x4-001' }] }),
      rawRecord({ completedPuzzleIds: 42 }),
      rawRecord({ completedPuzzleIds: ['ok', ''] }),
      rawRecord({ completedPuzzleIds: [[]] }),
      JSON.stringify({ version: 1, unlockedPuzzleIds: [], completedPuzzleIds: [] }),
    ];
    for (const raw of invalidRecords) {
      expect(parseClassicProgress(raw)).toBeNull();
    }
  });

  it('rejects a missing or non-object star map', () => {
    const invalidRecords = [
      JSON.stringify({
        version: 1,
        unlockedPuzzleIds: [],
        completedPuzzleIds: [],
      }),
      rawRecord({ bestStarsByPuzzleId: [] }),
      rawRecord({ bestStarsByPuzzleId: '3' }),
      rawRecord({ bestStarsByPuzzleId: 3 }),
      rawRecord({ bestStarsByPuzzleId: null }),
    ];
    for (const raw of invalidRecords) {
      expect(parseClassicProgress(raw)).toBeNull();
    }
  });

  it('drops individual invalid star values while keeping valid entries', () => {
    const parsed = parseClassicProgress(
      rawRecord({
        bestStarsByPuzzleId: {
          zero: 0,
          four: 4,
          fractional: 1.5,
          stringValue: '3',
          nullValue: null,
          one: 1,
          two: 2,
          three: 3,
        },
      }),
    );

    expect(parsed?.bestStarsByPuzzleId).toEqual({ one: 1, two: 2, three: 3 });
  });

  it('normalizes star keys into deterministic order', () => {
    const parsed = parseClassicProgress(
      rawRecord({ bestStarsByPuzzleId: { zeta: 1, alpha: 2, middle: 3 } }),
    );

    expect(Object.keys(parsed?.bestStarsByPuzzleId ?? {})).toEqual([
      'alpha',
      'middle',
      'zeta',
    ]);
  });
});

describe('serializeClassicProgress', () => {
  it('writes a deterministic versioned payload', () => {
    const serialized = serializeClassicProgress(
      record({
        unlockedPuzzleIds: ['4x4-001', 'legacy-unlocked'],
        completedPuzzleIds: ['4x4-001', 'legacy-completed'],
        bestStarsByPuzzleId: {
          zeta: 1,
          '4x4-001': 3,
          alpha: 2,
        },
      }),
    );

    expect(serialized).toBe(
      '{"version":1,"unlockedPuzzleIds":["4x4-001","legacy-unlocked"],' +
        '"completedPuzzleIds":["4x4-001","legacy-completed"],' +
        '"bestStarsByPuzzleId":{"4x4-001":3,"alpha":2,"zeta":1}}',
    );
  });

  it('round-trips through parsing without losing unknown IDs', () => {
    const original = record({
      unlockedPuzzleIds: ['legacy-unlocked', '4x4-001'],
      completedPuzzleIds: ['legacy-completed'],
      bestStarsByPuzzleId: { 'legacy-stars': 2, '4x4-001': 3 },
    });

    expect(parseClassicProgress(serializeClassicProgress(original))).toEqual(original);
  });

  it('rejects unsupported versions and invalid star values instead of writing them', () => {
    expect(() =>
      serializeClassicProgress(record({ version: 2 as unknown as 1 })),
    ).toThrow(TypeError);
    expect(() =>
      serializeClassicProgress(
        record({ bestStarsByPuzzleId: { broken: 0 as unknown as StarRating } }),
      ),
    ).toThrow(TypeError);
  });
});

describe('loadClassicProgress', () => {
  it('reports a missing key without writing', async () => {
    const storage = new MemoryStorage();

    await expect(loadClassicProgress(storage)).resolves.toEqual({ status: 'missing' });
    expect(storage.reads).toEqual([CLASSIC_PROGRESS_KEY]);
    expect(storage.writes).toHaveLength(0);
  });

  it('loads a valid record without writing', async () => {
    const storage = new MemoryStorage({
      [CLASSIC_PROGRESS_KEY]: rawRecord({
        unlockedPuzzleIds: ['4x4-001'],
        completedPuzzleIds: [],
        bestStarsByPuzzleId: { '4x4-001': 2 },
      }),
    });

    await expect(loadClassicProgress(storage)).resolves.toEqual({
      status: 'loaded',
      record: record({
        unlockedPuzzleIds: ['4x4-001'],
        bestStarsByPuzzleId: { '4x4-001': 2 },
      }),
    });
    expect(storage.writes).toHaveLength(0);
  });

  it('reports an invalid record with its raw text intact', async () => {
    const raw = '{"version":1,"unlockedPuzzleIds":[]}';
    const storage = new MemoryStorage({ [CLASSIC_PROGRESS_KEY]: raw });

    await expect(loadClassicProgress(storage)).resolves.toEqual({
      status: 'invalid',
      raw,
    });
    expect(storage.writes).toHaveLength(0);
  });

  it('reports read rejection as an error instead of missing data', async () => {
    const storage: KeyValueStorage = {
      getItem: async () => {
        throw new Error('read failed');
      },
      setItem: async () => undefined,
      removeItem: async () => undefined,
    };

    await expect(loadClassicProgress(storage)).resolves.toEqual({ status: 'error' });
  });
});

describe('saveClassicProgress', () => {
  it('writes the versioned record through the storage interface', async () => {
    const storage = new MemoryStorage();
    await saveClassicProgress(
      storage,
      record({
        unlockedPuzzleIds: ['4x4-001'],
        completedPuzzleIds: [],
        bestStarsByPuzzleId: { '4x4-001': 3 },
      }),
    );

    expect(storage.writes).toEqual([
      {
        key: CLASSIC_PROGRESS_KEY,
        value:
          '{"version":1,"unlockedPuzzleIds":["4x4-001"],' +
          '"completedPuzzleIds":[],"bestStarsByPuzzleId":{"4x4-001":3}}',
      },
    ]);
  });

  it('propagates write failures', async () => {
    const storage: KeyValueStorage = {
      getItem: async () => null,
      setItem: async () => {
        throw new Error('write failed');
      },
      removeItem: async () => undefined,
    };

    await expect(saveClassicProgress(storage, record())).rejects.toThrow('write failed');
  });
});

describe('backupInvalidClassicProgress', () => {
  it('copies the unusable record to the backup key without touching the main key', async () => {
    const raw = 'not json';
    const storage = new MemoryStorage({ [CLASSIC_PROGRESS_KEY]: raw });

    await backupInvalidClassicProgress(storage, raw);

    expect(storage.values.get(CLASSIC_PROGRESS_BACKUP_KEY)).toBe(raw);
    expect(storage.values.get(CLASSIC_PROGRESS_KEY)).toBe(raw);
    expect(storage.writes).toEqual([{ key: CLASSIC_PROGRESS_BACKUP_KEY, value: raw }]);
  });

  it('rejects on backup failure and leaves the original record untouched', async () => {
    const raw = 'not json';
    const values = new Map<string, string>([[CLASSIC_PROGRESS_KEY, raw]]);
    const storage: KeyValueStorage = {
      getItem: async (key) => values.get(key) ?? null,
      setItem: async () => {
        throw new Error('backup failed');
      },
      removeItem: async () => undefined,
    };

    await expect(backupInvalidClassicProgress(storage, raw)).rejects.toThrow('backup failed');
    expect(values.get(CLASSIC_PROGRESS_KEY)).toBe(raw);
    expect(values.has(CLASSIC_PROGRESS_BACKUP_KEY)).toBe(false);
  });
});
