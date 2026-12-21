import {
  SETTINGS_BACKUP_KEY,
  SETTINGS_KEY,
  SETTINGS_VERSION,
  DEFAULT_SETTINGS,
  backupInvalidSettings,
  loadSettings,
  parseSettings,
  saveSettings,
  serializeSettings,
  type SettingsRecord,
} from '../../src/settings/settings';
import {
  CLASSIC_PROGRESS_KEY,
  serializeClassicProgress,
  type ClassicProgressRecord,
} from '../../src/storage/classicProgress';
import type { KeyValueStorage } from '../../src/storage/keyValue';

class MemoryStorage implements KeyValueStorage {
  readonly values = new Map<string, string>();
  readonly reads: string[] = [];
  readonly writes: { key: string; value: string }[] = [];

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

function settingsRecord(overrides: Partial<SettingsRecord> = {}): SettingsRecord {
  return {
    version: SETTINGS_VERSION,
    hapticsEnabled: true,
    classicTutorialCompleted: false,
    language: null,
    theme: 'dark',
    seenModeIntros: { classic: false, endless: false },
    ...overrides,
  };
}

function rawSettings(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    version: SETTINGS_VERSION,
    hapticsEnabled: true,
    classicTutorialCompleted: false,
    ...overrides,
  });
}

function classicProgressRaw(): string {
  const record: ClassicProgressRecord = {
    version: 1,
    unlockedPuzzleIds: ['4x4-001'],
    completedPuzzleIds: [],
    bestStarsByPuzzleId: {},
  };
  return serializeClassicProgress(record);
}

describe('settings constants', () => {
  it('uses a versioned main key and a separate backup key', () => {
    expect(SETTINGS_KEY).toBe('rectpuzzle.settings.v1');
    expect(SETTINGS_VERSION).toBe(1);
    expect(SETTINGS_BACKUP_KEY).toBe('rectpuzzle.settings.v1.corrupt');
    expect(SETTINGS_BACKUP_KEY).toContain(SETTINGS_KEY);
  });

  it('defaults a new player to haptics ON, sound ON, and tutorial incomplete', () => {
    expect(DEFAULT_SETTINGS).toEqual({
      version: 1,
      hapticsEnabled: true,
      classicTutorialCompleted: false,
      language: null,
      theme: 'dark',
      seenModeIntros: { classic: false, endless: false },
    });
  });
});

describe('parseSettings', () => {
  it('parses a complete versioned record', () => {
    expect(
      parseSettings(
        rawSettings({
          hapticsEnabled: false,
          classicTutorialCompleted: true,
        }),
      ),
    ).toEqual({
      version: 1,
      hapticsEnabled: false,
      classicTutorialCompleted: true,
      language: null,
      theme: 'dark',
      seenModeIntros: { classic: false, endless: false },
    });
  });

  it('rejects missing data, corrupt JSON, non-objects, and unknown versions', () => {
    for (const raw of [
      null,
      '',
      '{',
      'not json',
      'null',
      '[]',
      '42',
      '"record"',
      rawSettings({ version: 0 }),
      rawSettings({ version: 2 }),
      rawSettings({ version: '1' }),
      rawSettings({ version: null }),
    ]) {
      expect(parseSettings(raw)).toBeNull();
    }
  });

  it('rejects malformed field types instead of coercing them', () => {
    for (const key of [
      'hapticsEnabled',
      'classicTutorialCompleted',
    ] as const) {
      expect(parseSettings(rawSettings({ [key]: 'true' }))).toBeNull();
      expect(parseSettings(rawSettings({ [key]: 1 }))).toBeNull();
      expect(parseSettings(rawSettings({ [key]: null }))).toBeNull();
    }
  });

  it('rejects records with a missing field', () => {
    expect(
      parseSettings(
        JSON.stringify({
          version: 1,
          hapticsEnabled: true,
        }),
      ),
    ).toBeNull();
  });

  it('normalizes a missing language to null for legacy records', () => {
    expect(parseSettings(rawSettings())).toEqual(settingsRecord({ language: null }));
  });

  it('accepts explicit language preferences', () => {
    expect(parseSettings(rawSettings({ language: 'tr' }))?.language).toBe('tr');
    expect(parseSettings(rawSettings({ language: 'en' }))?.language).toBe('en');
    expect(parseSettings(rawSettings({ language: null }))?.language).toBeNull();
  });

  it('normalizes invalid language values without discarding other settings', () => {
    for (const language of ['de', 'EN', 42, true, {}, '', []]) {
      expect(
        parseSettings(
          rawSettings({
            hapticsEnabled: false,
            classicTutorialCompleted: true,
            language,
          }),
        ),
      ).toEqual({
        version: 1,
        hapticsEnabled: false,
        classicTutorialCompleted: true,
        language: null,
        theme: 'dark',
        seenModeIntros: { classic: false, endless: false },
      });
    }
  });

  it('keeps the original dark theme for records written before the theme option', () => {
    expect(parseSettings(rawSettings())?.theme).toBe('dark');
  });

  it('accepts explicit theme preferences and normalizes unknown values to dark', () => {
    expect(parseSettings(rawSettings({ theme: 'light' }))?.theme).toBe('light');
    expect(parseSettings(rawSettings({ theme: 'dark' }))?.theme).toBe('dark');
    expect(parseSettings(rawSettings({ theme: null }))?.theme).toBeNull();
    for (const theme of ['LIGHT', 42, true, {}, '']) {
      expect(parseSettings(rawSettings({ theme }))?.theme).toBe('dark');
    }
  });
});

describe('serializeSettings', () => {
  it('writes a deterministic versioned payload', () => {
    expect(
      serializeSettings(
        settingsRecord({
          hapticsEnabled: false,
          classicTutorialCompleted: true,
        }),
      ),
    ).toBe(
      '{"version":1,"hapticsEnabled":false,' +
        '"classicTutorialCompleted":true,"language":null,"theme":"dark",' +
        '"seenModeIntros":{"classic":false,"endless":false}}',
    );
  });

  it('still reads a record saved by 1.0 builds that stored a sound setting', () => {
    const legacy =
      '{"version":1,"hapticsEnabled":false,"soundEnabled":true,' +
      '"classicTutorialCompleted":true,"language":"tr","theme":"light",' +
      '"seenModeIntros":{"classic":true,"endless":false}}';
    expect(parseSettings(legacy)).toEqual(
      settingsRecord({
        hapticsEnabled: false,
        classicTutorialCompleted: true,
        language: 'tr',
        theme: 'light',
        seenModeIntros: { classic: true, endless: false },
      }),
    );
  });

  it('round-trips through parsing', () => {
    const record = settingsRecord({
      hapticsEnabled: false,
      classicTutorialCompleted: true,
      language: 'tr',
    });
    expect(parseSettings(serializeSettings(record))).toEqual(record);
  });

  it('round-trips the theme preference', () => {
    for (const theme of ['dark', 'light', null] as const) {
      const record = settingsRecord({ theme });
      expect(parseSettings(serializeSettings(record))).toEqual(record);
    }
  });

  it('serializes an explicit language preference', () => {
    expect(JSON.parse(serializeSettings(settingsRecord({ language: 'tr' }))).language).toBe('tr');
  });

  it('rejects unsupported versions and malformed values', () => {
    expect(() =>
      serializeSettings(settingsRecord({ version: 2 as unknown as 1 })),
    ).toThrow(TypeError);
    expect(() =>
      serializeSettings(
        settingsRecord({ hapticsEnabled: 'yes' as unknown as boolean }),
      ),
    ).toThrow(TypeError);
    expect(() =>
      serializeSettings(settingsRecord({ language: 'de' as unknown as 'en' })),
    ).toThrow(TypeError);
  });
});

describe('loadSettings tutorial eligibility', () => {
  it('treats a confirmed missing Classic progress record as a new player', async () => {
    const storage = new MemoryStorage();

    await expect(loadSettings(storage)).resolves.toEqual({
      status: 'missing',
      record: settingsRecord({ classicTutorialCompleted: false }),
    });
    expect(storage.reads).toEqual([SETTINGS_KEY, CLASSIC_PROGRESS_KEY]);
    expect(storage.writes).toHaveLength(0);
  });

  it('treats any existing Classic progress record as a returning player', async () => {
    const storage = new MemoryStorage({
      [CLASSIC_PROGRESS_KEY]: classicProgressRaw(),
    });

    await expect(loadSettings(storage)).resolves.toEqual({
      status: 'missing',
      record: settingsRecord({ classicTutorialCompleted: true }),
    });
    expect(storage.writes).toHaveLength(0);
    expect(storage.values.get(CLASSIC_PROGRESS_KEY)).toBe(classicProgressRaw());
  });

  it('treats an unlocked-only Classic record as a returning player', async () => {
    const storage = new MemoryStorage({
      [CLASSIC_PROGRESS_KEY]: classicProgressRaw(),
    });

    const result = await loadSettings(storage);

    expect(result.status).toBe('missing');
    if (result.status === 'missing') {
      expect(result.record.classicTutorialCompleted).toBe(true);
    }
  });

  it('uses a stored settings record without consulting Classic progress', async () => {
    const stored = settingsRecord({
      hapticsEnabled: false,
      classicTutorialCompleted: false,
    });
    const storage = new MemoryStorage({ [SETTINGS_KEY]: serializeSettings(stored) });

    await expect(loadSettings(storage)).resolves.toEqual({
      status: 'loaded',
      record: stored,
    });
    expect(storage.reads).toEqual([SETTINGS_KEY]);
    expect(storage.writes).toHaveLength(0);
  });

  it('keeps eligibility unresolved when the Classic progress read fails', async () => {
    const storage: KeyValueStorage = {
      getItem: async (key) => {
        if (key === CLASSIC_PROGRESS_KEY) {
          throw new Error('classic read failed');
        }
        return null;
      },
      setItem: async () => undefined,
      removeItem: async () => undefined,
    };

    await expect(loadSettings(storage)).resolves.toEqual({ status: 'error' });
  });
});

describe('loadSettings corrupt-record handling', () => {
  it('returns an invalid record and derives defaults from Classic progress', async () => {
    const raw = '{"version":1,"hapticsEnabled":"yes"}';
    const storage = new MemoryStorage({
      [SETTINGS_KEY]: raw,
      [CLASSIC_PROGRESS_KEY]: classicProgressRaw(),
    });

    await expect(loadSettings(storage)).resolves.toEqual({
      status: 'invalid',
      raw,
      record: settingsRecord({ classicTutorialCompleted: true }),
    });
    expect(storage.values.has(SETTINGS_BACKUP_KEY)).toBe(false);
    expect(storage.values.get(SETTINGS_KEY)).toBe(raw);
  });

  it('loads a record with an invalid language without discarding other settings', async () => {
    const raw = rawSettings({
      hapticsEnabled: false,
      classicTutorialCompleted: true,
      language: 'de',
    });
    const storage = new MemoryStorage({ [SETTINGS_KEY]: raw });

    await expect(loadSettings(storage)).resolves.toEqual({
      status: 'loaded',
      record: settingsRecord({
        hapticsEnabled: false,
        classicTutorialCompleted: true,
        language: null,
      }),
    });
    expect(storage.values.has(SETTINGS_BACKUP_KEY)).toBe(false);
    expect(storage.writes).toHaveLength(0);
  });

  it('loads a legacy record without a language field', async () => {
    const raw = rawSettings();
    const storage = new MemoryStorage({ [SETTINGS_KEY]: raw });

    await expect(loadSettings(storage)).resolves.toEqual({
      status: 'loaded',
      record: settingsRecord({ language: null }),
    });
    expect(storage.writes).toHaveLength(0);
  });

  it('does not write when the caller decides how to handle an invalid record', async () => {
    const raw = 'not json';
    const storage = new MemoryStorage({ [SETTINGS_KEY]: raw });

    await expect(loadSettings(storage)).resolves.toEqual({
      status: 'invalid',
      raw,
      record: settingsRecord({ classicTutorialCompleted: false }),
    });
    expect(storage.writes).toHaveLength(0);
    expect(storage.values.get(SETTINGS_KEY)).toBe(raw);
  });

  it('reports an error when eligibility cannot be read for an invalid record', async () => {
    const raw = 'not json';
    const values = new Map<string, string>([[SETTINGS_KEY, raw]]);
    const storage: KeyValueStorage = {
      getItem: async (key) => {
        if (key === CLASSIC_PROGRESS_KEY) {
          throw new Error('classic read failed');
        }
        return values.get(key) ?? null;
      },
      setItem: async (key, value) => {
        values.set(key, value);
      },
      removeItem: async () => undefined,
    };

    await expect(loadSettings(storage)).resolves.toEqual({ status: 'error' });
    expect(values.has(SETTINGS_BACKUP_KEY)).toBe(false);
  });

  it('reports a settings read rejection as an error instead of a new player', async () => {
    const storage: KeyValueStorage = {
      getItem: async () => {
        throw new Error('settings read failed');
      },
      setItem: async () => undefined,
      removeItem: async () => undefined,
    };

    await expect(loadSettings(storage)).resolves.toEqual({ status: 'error' });
  });
});

describe('saveSettings and backupInvalidSettings', () => {
  it('writes the versioned record through the storage interface', async () => {
    const storage = new MemoryStorage();

    await saveSettings(storage, settingsRecord({ hapticsEnabled: false }));

    expect(storage.writes).toEqual([
      {
        key: SETTINGS_KEY,
        value:
          '{"version":1,"hapticsEnabled":false,' +
          '"classicTutorialCompleted":false,"language":null,"theme":"dark",' +
          '"seenModeIntros":{"classic":false,"endless":false}}',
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

    await expect(saveSettings(storage, settingsRecord())).rejects.toThrow(
      'write failed',
    );
  });

  it('backs up invalid settings without touching the main key', async () => {
    const raw = 'not json';
    const storage = new MemoryStorage({ [SETTINGS_KEY]: raw });

    await backupInvalidSettings(storage, raw);

    expect(storage.values.get(SETTINGS_BACKUP_KEY)).toBe(raw);
    expect(storage.values.get(SETTINGS_KEY)).toBe(raw);
    expect(storage.writes).toEqual([{ key: SETTINGS_BACKUP_KEY, value: raw }]);
  });
});

describe('seen mode explanations', () => {
  it('treats a record written before the field existed as nothing seen', () => {
    expect(parseSettings(rawSettings())?.seenModeIntros).toEqual({
      classic: false,
      endless: false,
    });
  });

  it('reads the stored seen flags and ignores unusable values', () => {
    expect(
      parseSettings(rawSettings({ seenModeIntros: { classic: true, endless: 'yes' } }))
        ?.seenModeIntros,
    ).toEqual({ classic: true, endless: false });
  });
});
