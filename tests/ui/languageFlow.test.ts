import * as React from 'react';
import { act } from 'react';

import type { AppLanguage } from '../../src/i18n';
import { LanguageBridge } from '../../src/settings/LanguageBridge';
import { SettingsProvider } from '../../src/settings/SettingsProvider';
import {
  DEFAULT_SETTINGS,
  SETTINGS_KEY,
  parseSettings,
  serializeSettings,
} from '../../src/settings/settings';
import type { KeyValueStorage } from '../../src/storage/keyValue';
import { ModeSelectScreen } from '../../src/ui/ModeSelectScreen';
import { SettingsScreen } from '../../src/ui/SettingsScreen';
import {
  findByTestID,
  press,
  renderTree,
  textsIn,
} from '../support/testRenderer';

class MemoryStorage implements KeyValueStorage {
  readonly values = new Map<string, string>();

  constructor(initial?: Record<string, string>) {
    for (const [key, value] of Object.entries(initial ?? {})) {
      this.values.set(key, value);
    }
  }

  async getItem(key: string): Promise<string | null> {
    return this.values.get(key) ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    this.values.set(key, value);
  }

  async removeItem(key: string): Promise<void> {
    this.values.delete(key);
  }
}

async function flush(turns = 12): Promise<void> {
  await act(async () => {
    for (let turn = 0; turn < turns; turn += 1) {
      await Promise.resolve();
    }
  });
}

function detect(language: AppLanguage): () => AppLanguage {
  return () => language;
}

function renderModes(storage: KeyValueStorage, device: AppLanguage) {
  return renderTree(
    React.createElement(SettingsProvider, {
      storage,
      children: React.createElement(LanguageBridge, {
        detectLanguage: detect(device),
        children: React.createElement(ModeSelectScreen, {
          onSelectClassic: () => undefined,
          onSelectEndless: () => undefined,
          onOpenSettings: () => undefined,
        }),
      }),
    }),
  );
}

function renderSettings(storage: KeyValueStorage, device: AppLanguage) {
  return renderTree(
    React.createElement(SettingsProvider, {
      storage,
      children: React.createElement(LanguageBridge, {
        detectLanguage: detect(device),
        children: React.createElement(SettingsScreen, {
          onBack: () => undefined,
          classicLoadStatus: 'ready',
          onResetProgress: async () => undefined,
        }),
      }),
    }),
  );
}

function seeded(language: AppLanguage | null): MemoryStorage {
  return new MemoryStorage({
    [SETTINGS_KEY]: serializeSettings({ ...DEFAULT_SETTINGS, language }),
  });
}

describe('language selection flow', () => {
  it('uses Turkish on a fresh Turkish device', async () => {
    const mounted = await renderModes(new MemoryStorage(), 'tr');

    try {
      await flush();
      const texts = textsIn(mounted.container);
      expect(texts).toEqual(
        expect.arrayContaining(['Bir mod seç', 'Classic', 'Endless Series']),
      );
      expect(texts).not.toContain('Choose a mode');
    } finally {
      mounted.unmount();
    }
  });

  it('uses English on a fresh non-Turkish device', async () => {
    const mounted = await renderModes(new MemoryStorage(), 'en');

    try {
      await flush();
      const texts = textsIn(mounted.container);
      expect(texts).toEqual(expect.arrayContaining(['Choose a mode', 'Classic', 'Endless Series']));
      expect(texts).not.toContain('Bir mod seç');
    } finally {
      mounted.unmount();
    }
  });

  it('lets a manual English preference override a Turkish device', async () => {
    const mounted = await renderModes(seeded('en'), 'tr');

    try {
      await flush();
      expect(textsIn(mounted.container)).toContain('Choose a mode');
      expect(textsIn(mounted.container)).not.toContain('Bir mod seç');
    } finally {
      mounted.unmount();
    }
  });

  it('switches Settings copy immediately and persists the manual choice', async () => {
    const storage = new MemoryStorage();
    const mounted = await renderSettings(storage, 'en');

    try {
      await flush();
      expect(textsIn(mounted.container)).toContain('Settings');

      await press(findByTestID(mounted.container, 'settings-language-tr'));
      await flush();

      expect(textsIn(mounted.container)).toContain('Ayarlar');
      expect(textsIn(mounted.container)).toContain('Dil');
      expect(textsIn(mounted.container)).not.toContain('Settings');
      expect(parseSettings(storage.values.get(SETTINGS_KEY) ?? null)?.language).toBe('tr');
    } finally {
      mounted.unmount();
    }

    // Restart with an English device: the persisted Turkish choice wins.
    const remounted = await renderSettings(storage, 'en');

    try {
      await flush();
      expect(textsIn(remounted.container)).toContain('Ayarlar');
      expect(textsIn(remounted.container)).not.toContain('Settings');
    } finally {
      remounted.unmount();
    }
  });

  it('returns to the system language when System is selected', async () => {
    const storage = seeded('en');
    const mounted = await renderSettings(storage, 'tr');

    try {
      await flush();
      expect(textsIn(mounted.container)).toContain('Settings');

      await press(findByTestID(mounted.container, 'settings-language-system'));
      await flush();

      expect(textsIn(mounted.container)).toContain('Ayarlar');
      expect(parseSettings(storage.values.get(SETTINGS_KEY) ?? null)?.language).toBeNull();
    } finally {
      mounted.unmount();
    }
  });
});
