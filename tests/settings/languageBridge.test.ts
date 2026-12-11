import * as React from 'react';
import { act } from 'react';
import { Text } from 'react-native';

import { useTranslation } from '../../src/i18n/useTranslation';
import type { AppLanguage } from '../../src/i18n/types';
import { LanguageBridge } from '../../src/settings/LanguageBridge';
import { SettingsProvider, useSettings } from '../../src/settings/SettingsProvider';
import {
  DEFAULT_SETTINGS,
  SETTINGS_KEY,
} from '../../src/settings/settings';
import type { SettingsApi } from '../../src/settings/useSettings';
import type { KeyValueStorage } from '../../src/storage/keyValue';
import { findByTestID, renderTree, textOf, type MountedTree } from '../support/testRenderer';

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

function rawRecord(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({ ...DEFAULT_SETTINGS, ...overrides });
}

async function flush(turns = 10): Promise<void> {
  await act(async () => {
    for (let turn = 0; turn < turns; turn += 1) {
      await Promise.resolve();
    }
  });
}

let settingsApi: SettingsApi | null = null;

function BridgeProbe() {
  const { language } = useTranslation();
  settingsApi = useSettings();
  return React.createElement(Text, { testID: 'language-probe' }, language);
}

function detect(language: AppLanguage): () => AppLanguage {
  return () => language;
}

function renderBridge(storage: KeyValueStorage, detectLanguage: () => AppLanguage) {
  settingsApi = null;
  return renderTree(
    React.createElement(SettingsProvider, {
      storage,
      children: React.createElement(LanguageBridge, {
        detectLanguage,
        children: React.createElement(BridgeProbe),
      }),
    }),
  );
}

function probeText(mounted: MountedTree): string {
  return textOf(findByTestID(mounted.container, 'language-probe'));
}

describe('LanguageBridge', () => {
  it('uses a persisted Turkish preference', async () => {
    const storage = new MemoryStorage({
      [SETTINGS_KEY]: rawRecord({ language: 'tr' }),
    });
    const mounted = await renderBridge(storage, detect('en'));

    try {
      await flush();
      expect(probeText(mounted)).toBe('tr');
    } finally {
      mounted.unmount();
    }
  });

  it('lets a manual English preference override a Turkish device', async () => {
    const storage = new MemoryStorage({
      [SETTINGS_KEY]: rawRecord({ language: 'en' }),
    });
    const mounted = await renderBridge(storage, detect('tr'));

    try {
      await flush();
      expect(probeText(mounted)).toBe('en');
    } finally {
      mounted.unmount();
    }
  });

  it('follows the device language when the preference is null', async () => {
    const storage = new MemoryStorage({
      [SETTINGS_KEY]: rawRecord({ language: null }),
    });
    const mounted = await renderBridge(storage, detect('tr'));

    try {
      await flush();
      expect(probeText(mounted)).toBe('tr');
    } finally {
      mounted.unmount();
    }
  });

  it('falls back to English for a non-Turkish device', async () => {
    const storage = new MemoryStorage();
    const mounted = await renderBridge(storage, detect('en'));

    try {
      await flush();
      expect(probeText(mounted)).toBe('en');
    } finally {
      mounted.unmount();
    }
  });

  it('normalizes an invalid stored language without losing other settings', async () => {
    const storage = new MemoryStorage({
      [SETTINGS_KEY]: rawRecord({ hapticsEnabled: false, language: 'de' }),
    });
    const mounted = await renderBridge(storage, detect('tr'));

    try {
      await flush();
      expect(probeText(mounted)).toBe('tr');
      expect(settingsApi?.settings.hapticsEnabled).toBe(false);
    } finally {
      mounted.unmount();
    }
  });

  it('updates consumers when the persisted preference changes', async () => {
    const storage = new MemoryStorage();
    const mounted = await renderBridge(storage, detect('en'));

    try {
      await flush();
      expect(probeText(mounted)).toBe('en');
      expect(settingsApi).not.toBeNull();

      await act(async () => {
        settingsApi?.setLanguage('tr');
      });
      await flush();

      expect(probeText(mounted)).toBe('tr');
    } finally {
      mounted.unmount();
    }
  });

  it('returns to the device language when the preference is cleared', async () => {
    const storage = new MemoryStorage({
      [SETTINGS_KEY]: rawRecord({ language: 'en' }),
    });
    const mounted = await renderBridge(storage, detect('tr'));

    try {
      await flush();
      expect(probeText(mounted)).toBe('en');

      await act(async () => {
        settingsApi?.setLanguage(null);
      });
      await flush();

      expect(probeText(mounted)).toBe('tr');
    } finally {
      mounted.unmount();
    }
  });
});
