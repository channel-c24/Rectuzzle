import * as Haptics from 'expo-haptics';
import * as React from 'react';
import { act } from 'react';
import { Platform } from 'react-native';

import { SettingsProvider, useSettings } from '../../src/settings/SettingsProvider';
import {
  SETTINGS_KEY,
  serializeSettings,
  type SettingsRecord,
} from '../../src/settings/settings';
import type { SettingsApi } from '../../src/settings/useSettings';
import type { KeyValueStorage } from '../../src/storage/keyValue';
import {
  REJECTION_PULSE_GAP_MS,
  createHapticFeedback,
  useHapticFeedback,
  type HapticFeedback,
} from '../../src/ui/haptics';
import { AUDIO_FEATURE } from '../../src/ui/audioFeature';
import { renderTree } from '../support/testRenderer';

jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Rigid: 'rigid' },
  NotificationFeedbackType: { Success: 'success' },
  impactAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
}));

const impactAsync = Haptics.impactAsync as unknown as jest.Mock;
const notificationAsync = Haptics.notificationAsync as unknown as jest.Mock;

function enabledHaptics(): HapticFeedback {
  return createHapticFeedback(() => true);
}

function settingsRecord(overrides: Partial<SettingsRecord> = {}): SettingsRecord {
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

async function flush(turns = 10): Promise<void> {
  await act(async () => {
    for (let turn = 0; turn < turns; turn += 1) {
      await Promise.resolve();
    }
  });
}

interface ProbeHandle {
  api: SettingsApi | null;
  haptics: HapticFeedback | null;
}

function HapticsProbe({ handle }: { readonly handle: ProbeHandle }): null {
  const api = useSettings();
  const haptics = useHapticFeedback();
  handle.api = api;
  handle.haptics = haptics;
  return null;
}

async function renderProbe(record?: Partial<SettingsRecord>) {
  const storage =
    record === undefined
      ? new MemoryStorage()
      : new MemoryStorage({ [SETTINGS_KEY]: serializeSettings(settingsRecord(record)) });
  const handle: ProbeHandle = { api: null, haptics: null };
  const mounted = await renderTree(
    React.createElement(SettingsProvider, {
      storage,
      children: React.createElement(HapticsProbe, { handle }),
    }),
  );
  await flush();

  return { handle, mounted };
}

beforeEach(() => {
  impactAsync.mockReset();
  impactAsync.mockImplementation(() => Promise.resolve());
  notificationAsync.mockReset();
  notificationAsync.mockImplementation(() => Promise.resolve());
});

describe('event mapping', () => {
  it('maps an accepted placement to one Light impact', () => {
    enabledHaptics().placementAccepted();

    expect(impactAsync).toHaveBeenCalledTimes(1);
    expect(impactAsync).toHaveBeenCalledWith('light');
    expect(notificationAsync).not.toHaveBeenCalled();
  });

  it('maps a removal to one Medium impact', () => {
    enabledHaptics().removal();

    expect(impactAsync).toHaveBeenCalledTimes(1);
    expect(impactAsync).toHaveBeenCalledWith('medium');
  });

  it('maps a classic completion to the Success notification', () => {
    enabledHaptics().classicCompletion();

    expect(notificationAsync).toHaveBeenCalledTimes(1);
    expect(notificationAsync).toHaveBeenCalledWith('success');
    expect(impactAsync).not.toHaveBeenCalled();
  });

  it('maps a rejected placement to two Rigid impacts one gap apart', () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
    try {
      const haptics = enabledHaptics();
      haptics.placementRejected();

      expect(impactAsync).toHaveBeenCalledTimes(1);
      expect(impactAsync).toHaveBeenLastCalledWith('rigid');

      jest.advanceTimersByTime(REJECTION_PULSE_GAP_MS - 1);
      expect(impactAsync).toHaveBeenCalledTimes(1);

      jest.advanceTimersByTime(1);
      expect(impactAsync).toHaveBeenCalledTimes(2);
      expect(impactAsync).toHaveBeenCalledWith('rigid');
    } finally {
      jest.useRealTimers();
    }
  });

  it('keeps the existing 110 ms rejection gap', () => {
    expect(REJECTION_PULSE_GAP_MS).toBe(110);
  });
});

describe('cancellation', () => {
  it('prevents the second rejection pulse when cancelled', () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
    try {
      const cancel = enabledHaptics().placementRejected();
      expect(impactAsync).toHaveBeenCalledTimes(1);

      cancel();
      jest.advanceTimersByTime(REJECTION_PULSE_GAP_MS * 2);

      expect(impactAsync).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it('invalidates the pending pulse when the generation changes', () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
    try {
      let generation = 0;
      const haptics = createHapticFeedback(
        () => true,
        () => generation,
      );

      haptics.placementRejected();
      expect(impactAsync).toHaveBeenCalledTimes(1);

      generation = 1;
      jest.advanceTimersByTime(REJECTION_PULSE_GAP_MS);

      expect(impactAsync).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it('does not resurrect an invalidated pulse after an OFF -> ON cycle', () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
    try {
      let enabled = true;
      let generation = 0;
      const haptics = createHapticFeedback(
        () => enabled,
        () => generation,
      );

      haptics.placementRejected();
      expect(impactAsync).toHaveBeenCalledTimes(1);

      jest.advanceTimersByTime(REJECTION_PULSE_GAP_MS - 50);

      enabled = false;
      generation += 1;
      enabled = true;
      generation += 1;

      jest.advanceTimersByTime(REJECTION_PULSE_GAP_MS);

      expect(impactAsync).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('disabled setting', () => {
  it('produces no haptic calls for any event', () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
    try {
      const haptics = createHapticFeedback(() => false);

      haptics.placementAccepted();
      haptics.removal();
      haptics.classicCompletion();
      const cancel = haptics.placementRejected();
      cancel();
      jest.advanceTimersByTime(REJECTION_PULSE_GAP_MS * 2);

      expect(impactAsync).not.toHaveBeenCalled();
      expect(notificationAsync).not.toHaveBeenCalled();
      expect(jest.getTimerCount()).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('web platform', () => {
  it('never calls native haptics and schedules nothing', () => {
    const original = Platform.OS;
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' });
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });

    try {
      const haptics = enabledHaptics();

      haptics.placementAccepted();
      haptics.removal();
      haptics.classicCompletion();
      haptics.placementRejected();

      expect(jest.getTimerCount()).toBe(0);
      jest.advanceTimersByTime(REJECTION_PULSE_GAP_MS * 2);

      expect(impactAsync).not.toHaveBeenCalled();
      expect(notificationAsync).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
      Object.defineProperty(Platform, 'OS', { configurable: true, value: original });
    }
  });
});

describe('failure handling', () => {
  it('swallows synchronous exceptions from every event', () => {
    impactAsync.mockImplementation(() => {
      throw new Error('sync failure');
    });
    notificationAsync.mockImplementation(() => {
      throw new Error('sync failure');
    });

    const haptics = enabledHaptics();

    expect(() => haptics.placementAccepted()).not.toThrow();
    expect(() => haptics.removal()).not.toThrow();
    expect(() => haptics.classicCompletion()).not.toThrow();
  });

  it('still schedules the second rejection pulse when the first pulse throws', () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
    try {
      impactAsync.mockImplementationOnce(() => {
        throw new Error('sync failure');
      });

      enabledHaptics().placementRejected();
      jest.advanceTimersByTime(REJECTION_PULSE_GAP_MS);

      expect(impactAsync).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });

  it('attaches a rejection handler to the returned promise', () => {
    const catchSpy = jest.fn(() => Promise.resolve());
    impactAsync.mockImplementation(() => ({ catch: catchSpy }) as unknown as Promise<void>);

    enabledHaptics().placementAccepted();

    expect(catchSpy).toHaveBeenCalledTimes(1);
  });

  it('does not throw when the haptics promise rejects', async () => {
    impactAsync.mockImplementation(() => Promise.reject(new Error('async failure')));
    notificationAsync.mockImplementation(() => Promise.reject(new Error('async failure')));

    const haptics = enabledHaptics();

    expect(() => haptics.placementAccepted()).not.toThrow();
    expect(() => haptics.removal()).not.toThrow();
    expect(() => haptics.classicCompletion()).not.toThrow();

    await flush();
  });
});

describe('settings integration', () => {
  it('keeps the context fallback haptics on when no provider is mounted', async () => {
    const handle: ProbeHandle = { api: null, haptics: null };
    const mounted = await renderTree(React.createElement(HapticsProbe, { handle }));

    try {
      await flush();

      expect(handle.api).not.toBeNull();
      expect(handle.haptics).not.toBeNull();
      expect(handle.api!.settings.hapticsEnabled).toBe(true);

      handle.haptics!.removal();
      expect(impactAsync).toHaveBeenCalledTimes(1);
      expect(impactAsync).toHaveBeenCalledWith('medium');
    } finally {
      mounted.unmount();
    }
  });

  it('triggers feedback when the stored setting is on', async () => {
    const { handle, mounted } = await renderProbe();

    try {
      expect(handle.api!.settings.hapticsEnabled).toBe(true);

      handle.haptics!.removal();
      expect(impactAsync).toHaveBeenCalledTimes(1);
    } finally {
      mounted.unmount();
    }
  });

  it('suppresses every event when the stored setting is off', async () => {
    const { handle, mounted } = await renderProbe({ hapticsEnabled: false });
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });

    try {
      expect(handle.api!.settings.hapticsEnabled).toBe(false);

      handle.haptics!.placementAccepted();
      handle.haptics!.removal();
      handle.haptics!.classicCompletion();
      handle.haptics!.placementRejected();

      jest.advanceTimersByTime(REJECTION_PULSE_GAP_MS * 2);

      expect(impactAsync).not.toHaveBeenCalled();
      expect(notificationAsync).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
      mounted.unmount();
    }
  });

  it('applies a setting change immediately without replacing the API object', async () => {
    const { handle, mounted } = await renderProbe();

    try {
      const haptics = handle.haptics!;

      haptics.removal();
      expect(impactAsync).toHaveBeenCalledTimes(1);

      await act(async () => {
        handle.api!.setHapticsEnabled(false);
      });
      await flush();

      haptics.removal();
      expect(impactAsync).toHaveBeenCalledTimes(1);

      await act(async () => {
        handle.api!.setHapticsEnabled(true);
      });
      await flush();

      expect(handle.haptics).toBe(haptics);
      haptics.removal();
      expect(impactAsync).toHaveBeenCalledTimes(2);
      expect(impactAsync).toHaveBeenLastCalledWith('medium');
    } finally {
      mounted.unmount();
    }
  });

  it('permanently invalidates a pending pulse toggled off and on before the deadline', async () => {
    const { handle, mounted } = await renderProbe();
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });

    try {
      handle.haptics!.placementRejected();
      expect(impactAsync).toHaveBeenCalledTimes(1);

      jest.advanceTimersByTime(60);
      expect(impactAsync).toHaveBeenCalledTimes(1);

      await act(async () => {
        handle.api!.setHapticsEnabled(false);
      });
      await act(async () => {
        handle.api!.setHapticsEnabled(true);
      });
      await flush();

      jest.advanceTimersByTime(REJECTION_PULSE_GAP_MS);
      expect(impactAsync).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
      mounted.unmount();
    }
  });

  it('keeps the sound setting independent from haptics', async () => {
    const { handle, mounted } = await renderProbe({ soundEnabled: false });

    try {
      handle.haptics!.removal();
      expect(impactAsync).toHaveBeenCalledTimes(1);

      await act(async () => {
        handle.api!.setSoundEnabled(true);
      });
      await flush();

      handle.haptics!.removal();
      expect(impactAsync).toHaveBeenCalledTimes(2);

      await act(async () => {
        handle.api!.setSoundEnabled(false);
      });
      await flush();

      handle.haptics!.removal();
      expect(impactAsync).toHaveBeenCalledTimes(3);
    } finally {
      mounted.unmount();
    }
  });

  it('keeps haptics working while the release audio switch is disabled', async () => {
    AUDIO_FEATURE.enabled = false;
    const { handle, mounted } = await renderProbe();

    try {
      handle.haptics!.placementAccepted();
      handle.haptics!.removal();
      handle.haptics!.classicCompletion();

      expect(impactAsync).toHaveBeenCalledTimes(2);
      expect(notificationAsync).toHaveBeenCalledTimes(1);
    } finally {
      AUDIO_FEATURE.enabled = true;
      mounted.unmount();
    }
  });
});
