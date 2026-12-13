import * as React from 'react';
import { act } from 'react';
import { Linking } from 'react-native';

import appConfig from '../../app.json';
import * as adsSdk from '../../src/ads/adsSdk';
import { I18nProvider, type AppLanguage } from '../../src/i18n';
import { SettingsProvider } from '../../src/settings/SettingsProvider';
import {
  SETTINGS_KEY,
  parseSettings,
  serializeSettings,
  type SettingsRecord,
} from '../../src/settings/settings';
import { SettingsScreen } from '../../src/ui/SettingsScreen';
import { AUDIO_FEATURE } from '../../src/ui/audioFeature';
import { EXTERNAL_LINKS } from '../../src/ui/externalLinks';
import type { KeyValueStorage } from '../../src/storage/keyValue';
import {
  findByTestID,
  findNode,
  press,
  renderTree,
  textOf,
  textsIn,
  type RendererNode,
} from '../support/testRenderer';

jest.mock('../../src/ads/adsSdk', () => ({
  ADS_SUPPORTED: false,
  initializeAds: jest.fn(async () => false),
  createRewardedAd: jest.fn(() => null),
  isAdPrivacyOptionsRequired: jest.fn(async () => false),
  showAdPrivacyOptions: jest.fn(async () => undefined),
}));

const mockedAds = jest.mocked(adsSdk);

class MemoryStorage implements KeyValueStorage {
  readonly values = new Map<string, string>();
  readonly writes: { key: string; value: string }[] = [];

  constructor(initial?: Record<string, string>) {
    for (const [key, value] of Object.entries(initial ?? {})) {
      this.values.set(key, value);
    }
  }

  async getItem(key: string): Promise<string | null> {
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

class FlakyWriteStorage extends MemoryStorage {
  failWrites = true;

  async setItem(key: string, value: string): Promise<void> {
    if (this.failWrites) {
      throw new Error('write failed');
    }
    await super.setItem(key, value);
  }
}

function record(overrides: Partial<SettingsRecord> = {}): SettingsRecord {
  return {
    version: 1,
    hapticsEnabled: true,
    soundEnabled: true,
    classicTutorialCompleted: false,
    language: null,
    theme: 'dark',
    seenModeIntros: { classic: true, endless: true },
    ...overrides,
  };
}

async function flush(turns = 10): Promise<void> {
  await act(async () => {
    for (let turn = 0; turn < turns; turn += 1) {
      await Promise.resolve();
    }
  });
}

interface RenderSettingsOptions {
  readonly onBack?: jest.Mock;
  readonly onResetProgress?: jest.Mock<Promise<void>, []>;
  readonly classicLoadStatus?: 'loading' | 'ready' | 'unavailable';
  /** Defaults to Turkish so the existing copy expectations stay meaningful. */
  readonly language?: AppLanguage;
}

async function renderSettings(
  storage: KeyValueStorage,
  options: RenderSettingsOptions = {},
) {
  const onBack = options.onBack ?? jest.fn();
  const onResetProgress =
    options.onResetProgress ?? jest.fn<Promise<void>, []>(async () => undefined);
  const mounted = await renderTree(
    React.createElement(SettingsProvider, {
      storage,
      children: React.createElement(I18nProvider, {
        language: options.language ?? 'tr',
        children: React.createElement(SettingsScreen, {
          onBack,
          classicLoadStatus: options.classicLoadStatus ?? 'ready',
          onResetProgress,
        }),
      }),
    }),
  );
  await flush();
  return { mounted, onBack, onResetProgress };
}

async function changeSwitch(node: RendererNode, value: boolean): Promise<void> {
  const onChange = node.props.onChange;
  if (typeof onChange !== 'function') {
    throw new Error('Expected a switch onChange handler.');
  }

  await act(async () => {
    (onChange as (event: { nativeEvent: { value: boolean } }) => void)({
      nativeEvent: { value },
    });
  });
  await flush();
}

function savedRecord(storage: MemoryStorage): SettingsRecord {
  const raw = storage.values.get(SETTINGS_KEY);
  if (raw === undefined) {
    throw new Error('Expected a saved settings record.');
  }
  const parsed = parseSettings(raw);
  if (parsed === null) {
    throw new Error('Expected the saved settings record to be valid.');
  }
  return parsed;
}

beforeEach(() => {
  // The existing suites cover the full settings UI. Release-specific hiding is
  // asserted in the dedicated suite at the end of this file.
  AUDIO_FEATURE.enabled = true;
  // Links start hidden; tests that need one set it explicitly.
  EXTERNAL_LINKS.privacyPolicyUrl = null;
  EXTERNAL_LINKS.feedbackUrl = null;
});

const SHIPPED_PRIVACY_POLICY_URL = EXTERNAL_LINKS.privacyPolicyUrl;

afterEach(() => {
  EXTERNAL_LINKS.privacyPolicyUrl = null;
  EXTERNAL_LINKS.feedbackUrl = null;
  jest.clearAllMocks();
  jest.restoreAllMocks();
});

describe('SettingsScreen Turkish copy', () => {
  it('renders every required section and row', async () => {
    const storage = new MemoryStorage();
    const { mounted } = await renderSettings(storage);

    try {
      const texts = textsIn(mounted.container);
      for (const label of [
        'Ayarlar',
        'Oyun Deneyimi',
        'Titreşim',
        'Hareketi Azalt',
        'Dil',
        'Öğretici',
        'Öğreticiyi Tekrar Oynat',
        'Uygulama',
        'Sürüm',
        'Veri Yönetimi',
        'İlerlemeyi Sıfırla',
        'Geri',
      ]) {
        expect(texts).toContain(label);
      }

      expect(findByTestID(mounted.container, 'settings-screen')).toBeTruthy();
      expect(findByTestID(mounted.container, 'settings-haptics-row')).toBeTruthy();
      expect(
        findNode(
          mounted.container,
          (node) => node.props.testID === 'settings-sound-row',
        ),
      ).toBeNull();
      expect(
        findByTestID(mounted.container, 'settings-reduced-motion-row'),
      ).toBeTruthy();
      expect(
        findNode(
          mounted.container,
          (node) => node.props.testID === 'settings-privacy-row',
        ),
      ).toBeNull();
      expect(
        findNode(
          mounted.container,
          (node) => node.props.testID === 'settings-feedback-row',
        ),
      ).toBeNull();
      expect(
        textOf(findByTestID(mounted.container, 'settings-version-value')),
      ).toBe(appConfig.expo.version);
    } finally {
      mounted.unmount();
    }
  });

  it('defaults the haptics switch on for a new player', async () => {
    const storage = new MemoryStorage();
    const { mounted } = await renderSettings(storage);

    try {
      const haptics = findByTestID(mounted.container, 'settings-haptics-switch');

      expect(haptics.props.value).toBe(true);
      expect(haptics.props.accessibilityLabel).toBe('Titreşim');
      expect(
        findNode(
          mounted.container,
          (node) => node.props.testID === 'settings-sound-switch',
        ),
      ).toBeNull();
    } finally {
      mounted.unmount();
    }
  });

  it('shows Reduce Motion as a read-only device value', async () => {
    const storage = new MemoryStorage();
    const { mounted } = await renderSettings(storage);

    try {
      expect(
        textOf(findByTestID(mounted.container, 'settings-reduced-motion-value')),
      ).toBe('Kapalı');
      expect(
        findByTestID(mounted.container, 'settings-reduced-motion-value').props
          .accessibilityLabel,
      ).toBe('Hareketi Azalt, Kapalı');
    } finally {
      mounted.unmount();
    }
  });
});

describe('SettingsScreen switch behavior', () => {
  it('persists haptics without changing the stored sound value', async () => {
    const storage = new MemoryStorage({
      [SETTINGS_KEY]: serializeSettings(record({ soundEnabled: false })),
    });
    const { mounted } = await renderSettings(storage);

    try {
      const haptics = findByTestID(mounted.container, 'settings-haptics-switch');
      const onHapticsChange = haptics.props.onChange;
      expect(typeof onHapticsChange).toBe('function');

      await act(async () => {
        (onHapticsChange as (event: { nativeEvent: { value: boolean } }) => void)({
          nativeEvent: { value: false },
        });
      });
      await flush();

      expect(savedRecord(storage)).toEqual(
        record({ hapticsEnabled: false, soundEnabled: false }),
      );
    } finally {
      mounted.unmount();
    }
  });
});

describe('SettingsScreen tutorial action', () => {
  it('resets the tutorial flag and shows a Turkish confirmation', async () => {
    const storage = new MemoryStorage({
      [SETTINGS_KEY]: serializeSettings(record({ classicTutorialCompleted: true })),
    });
    const { mounted } = await renderSettings(storage);

    try {
      await press(
        findByTestID(mounted.container, 'settings-replay-tutorial-button'),
      );
      await flush();

      expect(savedRecord(storage).classicTutorialCompleted).toBe(false);
      expect(
        textOf(findByTestID(mounted.container, 'settings-tutorial-confirmation')),
      ).toBe(
        "Öğretici, Classic'e ya da Endless Series'e bir sonraki girişinde başlayacak. İki modun açıklama ekranı da yeniden gösterilecek.",
      );
    } finally {
      mounted.unmount();
    }
  });

  it('shows a storage warning when settings cannot be persisted', async () => {
    const storage: KeyValueStorage = {
      getItem: async () => {
        throw new Error('read failed');
      },
      setItem: async () => undefined,
      removeItem: async () => undefined,
    };
    const { mounted } = await renderSettings(storage);

    try {
      expect(
        textOf(findByTestID(mounted.container, 'settings-storage-warning')),
      ).toBe('Ayarlar şu anda doğrulanamadı; değişiklikler yalnızca bu oturumda geçerli.');
      expect(
        findNode(
          mounted.container,
          (node) => node.props.testID === 'settings-save-warning',
        ),
      ).toBeNull();
    } finally {
      mounted.unmount();
    }
  });
});

describe('SettingsScreen persistence warnings', () => {
  it('shows a save warning when a setting cannot be persisted', async () => {
    const storage = new FlakyWriteStorage();
    // Hydrate an existing record so this exercises a later save failure, not the
    // first-run eligibility persistence path.
    storage.values.set(SETTINGS_KEY, serializeSettings(record()));
    const { mounted } = await renderSettings(storage);

    try {
      await changeSwitch(
        findByTestID(mounted.container, 'settings-haptics-switch'),
        false,
      );

      expect(
        textOf(findByTestID(mounted.container, 'settings-save-warning')),
      ).toBe('Değişiklikler kaydedilemedi; yalnızca bu oturumda geçerli.');
      expect(
        findNode(
          mounted.container,
          (node) => node.props.testID === 'settings-storage-warning',
        ),
      ).toBeNull();
    } finally {
      mounted.unmount();
    }
  });

  it('clears the save warning after the latest settings persist', async () => {
    const storage = new FlakyWriteStorage();
    // Hydrate an existing record so this exercises a later save failure, not the
    // first-run eligibility persistence path.
    storage.values.set(SETTINGS_KEY, serializeSettings(record()));
    const { mounted } = await renderSettings(storage);

    try {
      await changeSwitch(
        findByTestID(mounted.container, 'settings-haptics-switch'),
        false,
      );
      expect(
        findNode(
          mounted.container,
          (node) => node.props.testID === 'settings-save-warning',
        ),
      ).not.toBeNull();

      storage.failWrites = false;
      await changeSwitch(
        findByTestID(mounted.container, 'settings-haptics-switch'),
        true,
      );

      expect(
        findNode(
          mounted.container,
          (node) => node.props.testID === 'settings-save-warning',
        ),
      ).toBeNull();
      expect(savedRecord(storage)).toEqual(record({ hapticsEnabled: true }));
    } finally {
      mounted.unmount();
    }
  });
});

describe('SettingsScreen navigation', () => {
  it('calls the back callback', async () => {
    const storage = new MemoryStorage();
    const onBack = jest.fn();
    const { mounted } = await renderSettings(storage, { onBack });

    try {
      await press(findByTestID(mounted.container, 'settings-back-button'));
      expect(onBack).toHaveBeenCalledTimes(1);
    } finally {
      mounted.unmount();
    }
  });
});

describe('SettingsScreen application section', () => {
  it('ships the published privacy policy and opens it in the active language', async () => {
    expect(SHIPPED_PRIVACY_POLICY_URL).toBe(
      'https://channel-c24.github.io/Rectuzzle/privacy/',
    );
    EXTERNAL_LINKS.privacyPolicyUrl = SHIPPED_PRIVACY_POLICY_URL;
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const storage = new MemoryStorage();
    const { mounted } = await renderSettings(storage);

    try {
      await press(findByTestID(mounted.container, 'settings-privacy-row'));
      expect(openURL).toHaveBeenCalledWith(
        'https://channel-c24.github.io/Rectuzzle/privacy/#tr',
      );
    } finally {
      mounted.unmount();
    }
  });

  it('opens configured privacy and feedback destinations', async () => {
    EXTERNAL_LINKS.privacyPolicyUrl = 'https://example.com/privacy';
    EXTERNAL_LINKS.feedbackUrl = 'mailto:help@example.com';
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const storage = new MemoryStorage();
    const { mounted } = await renderSettings(storage);

    try {
      await press(findByTestID(mounted.container, 'settings-privacy-row'));
      expect(openURL).toHaveBeenNthCalledWith(1, 'https://example.com/privacy#tr');

      await press(findByTestID(mounted.container, 'settings-feedback-row'));
      expect(openURL).toHaveBeenNthCalledWith(2, 'mailto:help@example.com');
      expect(
        findNode(
          mounted.container,
          (node) => node.props.testID === 'settings-link-error',
        ),
      ).toBeNull();
    } finally {
      mounted.unmount();
    }
  });

  it('opens ad privacy options where the law requires them', async () => {
    mockedAds.isAdPrivacyOptionsRequired.mockResolvedValueOnce(true);
    const storage = new MemoryStorage();
    const { mounted } = await renderSettings(storage);

    try {
      const row = findByTestID(mounted.container, 'settings-ad-privacy-row');
      expect(textsIn(row)).toContain('Reklam gizlilik seçenekleri');
      await press(row);
      expect(mockedAds.showAdPrivacyOptions).toHaveBeenCalledTimes(1);
    } finally {
      mounted.unmount();
    }
  });

  it('hides ad privacy options where they are not required', async () => {
    const storage = new MemoryStorage();
    const { mounted } = await renderSettings(storage);

    try {
      expect(mockedAds.isAdPrivacyOptionsRequired).toHaveBeenCalled();
      expect(
        findNode(
          mounted.container,
          (node) => node.props.testID === 'settings-ad-privacy-row',
        ),
      ).toBeNull();
    } finally {
      mounted.unmount();
    }
  });

  it('reports an external-link failure instead of claiming it opened', async () => {
    EXTERNAL_LINKS.privacyPolicyUrl = 'https://example.com/privacy';
    jest.spyOn(Linking, 'openURL').mockRejectedValueOnce(new Error('cannot open'));
    const storage = new MemoryStorage();
    const { mounted } = await renderSettings(storage);

    try {
      await press(findByTestID(mounted.container, 'settings-privacy-row'));
      await flush();

      expect(
        textOf(findByTestID(mounted.container, 'settings-link-error')),
      ).toBe('Bağlantı açılamadı.');
    } finally {
      mounted.unmount();
    }
  });
});

describe('SettingsScreen progress reset', () => {
  it('requires explicit confirmation and cancel leaves storage untouched', async () => {
    // Seed a stored record so the test observes only reset-driven writes, not
    // the first-run eligibility persistence.
    const storage = new MemoryStorage({
      [SETTINGS_KEY]: serializeSettings(record()),
    });
    const onResetProgress = jest.fn<Promise<void>, []>(async () => undefined);
    const { mounted } = await renderSettings(storage, { onResetProgress });

    try {
      await press(findByTestID(mounted.container, 'settings-reset-button'));

      expect(onResetProgress).not.toHaveBeenCalled();
      expect(storage.writes).toHaveLength(0);
      expect(findByTestID(mounted.container, 'settings-reset-dialog')).toBeTruthy();

      await press(findByTestID(mounted.container, 'settings-reset-cancel-button'));
      await flush();

      expect(onResetProgress).not.toHaveBeenCalled();
      expect(storage.writes).toHaveLength(0);
      expect(
        findNode(
          mounted.container,
          (node) => node.props.testID === 'settings-reset-dialog',
        ),
      ).toBeNull();
    } finally {
      mounted.unmount();
    }
  });

  it('runs one reset after confirmation and shows success', async () => {
    const storage = new MemoryStorage();
    const onResetProgress = jest.fn<Promise<void>, []>(async () => undefined);
    const { mounted } = await renderSettings(storage, { onResetProgress });

    try {
      await press(findByTestID(mounted.container, 'settings-reset-button'));
      await press(findByTestID(mounted.container, 'settings-reset-confirm-button'));
      await flush();

      expect(onResetProgress).toHaveBeenCalledTimes(1);
      expect(
        textOf(findByTestID(mounted.container, 'settings-reset-success')),
      ).toBe('İlerleme sıfırlandı.');
    } finally {
      mounted.unmount();
    }
  });

  it('prevents duplicate submissions and shows a loading state', async () => {
    let resolveReset!: () => void;
    const pendingReset = new Promise<void>((resolve) => {
      resolveReset = resolve;
    });
    const onResetProgress = jest.fn<Promise<void>, []>(() => pendingReset);
    const storage = new MemoryStorage();
    const { mounted } = await renderSettings(storage, { onResetProgress });

    try {
      await press(findByTestID(mounted.container, 'settings-reset-button'));
      await press(findByTestID(mounted.container, 'settings-reset-confirm-button'));

      const busyButton = findByTestID(
        mounted.container,
        'settings-reset-confirm-button',
      );
      expect(textOf(busyButton)).toBe('Sıfırlanıyor…');
      expect(busyButton.props.accessibilityState).toEqual({ disabled: true });

      await press(busyButton);
      expect(onResetProgress).toHaveBeenCalledTimes(1);

      resolveReset();
      await flush();
      expect(
        findByTestID(mounted.container, 'settings-reset-success'),
      ).toBeTruthy();
    } finally {
      mounted.unmount();
    }
  });

  it('shows an error on failure and allows a successful retry', async () => {
    const onResetProgress = jest
      .fn<Promise<void>, []>()
      .mockRejectedValueOnce(new Error('write failed'))
      .mockResolvedValueOnce(undefined);
    const storage = new MemoryStorage();
    const { mounted } = await renderSettings(storage, { onResetProgress });

    try {
      await press(findByTestID(mounted.container, 'settings-reset-button'));
      await press(findByTestID(mounted.container, 'settings-reset-confirm-button'));
      await flush();

      expect(
        textOf(findByTestID(mounted.container, 'settings-reset-error')),
      ).toBe('İlerleme sıfırlanamadı. Lütfen tekrar dene.');
      expect(
        findNode(
          mounted.container,
          (node) => node.props.testID === 'settings-reset-success',
        ),
      ).toBeNull();

      await press(findByTestID(mounted.container, 'settings-reset-button'));
      await press(findByTestID(mounted.container, 'settings-reset-confirm-button'));
      await flush();

      expect(onResetProgress).toHaveBeenCalledTimes(2);
      expect(
        findByTestID(mounted.container, 'settings-reset-success'),
      ).toBeTruthy();
    } finally {
      mounted.unmount();
    }
  });

  it('disables reset until Classic progress hydration is ready', async () => {
    const storage = new MemoryStorage();
    const { mounted } = await renderSettings(storage, {
      classicLoadStatus: 'loading',
    });

    try {
      expect(
        findByTestID(mounted.container, 'settings-reset-button').props
          .accessibilityState,
      ).toEqual({ disabled: true });
      expect(
        textOf(findByTestID(mounted.container, 'settings-reset-unavailable')),
      ).toBe('İlerleme sıfırlama şu anda kullanılamıyor.');
    } finally {
      mounted.unmount();
    }
  });

  it('disables reset when settings storage is unavailable', async () => {
    const storage: KeyValueStorage = {
      getItem: async () => {
        throw new Error('read failed');
      },
      setItem: async () => undefined,
      removeItem: async () => undefined,
    };
    const { mounted } = await renderSettings(storage);

    try {
      expect(
        findByTestID(mounted.container, 'settings-reset-button').props
          .accessibilityState,
      ).toEqual({ disabled: true });
    } finally {
      mounted.unmount();
    }
  });
});

describe('SettingsScreen release audio switch', () => {
  it('hides the sound control while audio is disabled', async () => {
    AUDIO_FEATURE.enabled = false;
    const storage = new MemoryStorage();
    const { mounted } = await renderSettings(storage);

    try {
      expect(findByTestID(mounted.container, 'settings-haptics-row')).toBeTruthy();
      expect(
        findNode(
          mounted.container,
          (node) => node.props.testID === 'settings-sound-row',
        ),
      ).toBeNull();
      expect(textsIn(mounted.container)).not.toContain('Ses Efektleri');
    } finally {
      AUDIO_FEATURE.enabled = true;
      mounted.unmount();
    }
  });

  it('preserves the stored sound setting while the control is hidden', async () => {
    AUDIO_FEATURE.enabled = false;
    const storage = new MemoryStorage({
      [SETTINGS_KEY]: serializeSettings(
        record({ hapticsEnabled: true, soundEnabled: false }),
      ),
    });
    const { mounted } = await renderSettings(storage);

    try {
      await changeSwitch(
        findByTestID(mounted.container, 'settings-haptics-switch'),
        false,
      );

      expect(savedRecord(storage)).toEqual(
        record({ hapticsEnabled: false, soundEnabled: false }),
      );
    } finally {
      AUDIO_FEATURE.enabled = true;
      mounted.unmount();
    }
  });
});
