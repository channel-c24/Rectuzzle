import * as ExpoAudio from 'expo-audio';
import * as React from 'react';
import { act } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import { SettingsProvider, useSettings } from '../../src/settings/SettingsProvider';
import {
  SETTINGS_KEY,
  serializeSettings,
  type SettingsRecord,
} from '../../src/settings/settings';
import type { SettingsApi } from '../../src/settings/useSettings';
import type { KeyValueStorage } from '../../src/storage/keyValue';
import {
  cancelRemoval,
  createRemovalSession,
  startRemoval,
} from '../../src/ui/endlessRemoval';
import {
  SOUND_AUDIO_MODE,
  SOUND_VOLUMES,
  createSoundFeedback,
  ensureAudioMode,
  useRemovalCountSound,
  useSoundFeedback,
  type SoundFeedback,
} from '../../src/ui/audio';
import { AUDIO_FEATURE } from '../../src/ui/audioFeature';
import { renderTree } from '../support/testRenderer';

interface MockPlayer {
  readonly source: unknown;
  volume: number;
  playing: boolean;
  readonly play: jest.Mock;
  readonly pause: jest.Mock;
  readonly seekTo: jest.Mock;
  readonly remove: jest.Mock;
}

const audioMock = (
  ExpoAudio as unknown as {
    __audioMock: {
      players: MockPlayer[];
      setAudioModeAsync: jest.Mock;
      reset: () => void;
    };
  }
).__audioMock;

function makePlayer() {
  return {
    volume: 1,
    play: jest.fn(),
    pause: jest.fn(),
    seekTo: jest.fn(() => Promise.resolve()),
  };
}

type TestSite = ReturnType<typeof makePlayer>;

function createPlayers(): Record<
  'placement' | 'removal' | 'classicCompletion' | 'endlessCompletion' | 'rejected',
  TestSite
> {
  return {
    placement: makePlayer(),
    removal: makePlayer(),
    classicCompletion: makePlayer(),
    endlessCompletion: makePlayer(),
    rejected: makePlayer(),
  };
}

function deferred(): {
  promise: Promise<void>;
  resolve: () => void;
  reject: (error: Error) => void;
} {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((settle, fail) => {
    resolve = () => settle();
    reject = (error) => fail(error);
  });
  return { promise, resolve, reject };
}

async function flush(turns = 10): Promise<void> {
  await act(async () => {
    for (let turn = 0; turn < turns; turn += 1) {
      await Promise.resolve();
    }
  });
}

function settingsRecord(overrides: Partial<SettingsRecord> = {}): SettingsRecord {
  return {
    version: 1,
    hapticsEnabled: true,
    soundEnabled: true,
    classicTutorialCompleted: false,
    language: null,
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

interface SoundProbeHandle {
  api: SettingsApi | null;
  sound: SoundFeedback | null;
}

function SoundProbe({ handle }: { readonly handle: SoundProbeHandle }): null {
  const api = useSettings();
  const sound = useSoundFeedback();
  handle.api = api;
  handle.sound = sound;
  return null;
}

async function renderProbe(record?: Partial<SettingsRecord>) {
  const storage =
    record === undefined
      ? new MemoryStorage()
      : new MemoryStorage({ [SETTINGS_KEY]: serializeSettings(settingsRecord(record)) });
  const handle: SoundProbeHandle = { api: null, sound: null };
  const mounted = await renderTree(
    React.createElement(SettingsProvider, {
      storage,
      children: React.createElement(SoundProbe, { handle }),
    }),
  );
  await flush();

  return { handle, mounted };
}

beforeEach(() => {
  // The existing suites cover the preserved enabled implementation. The
  // release-switch suite below flips this off explicitly.
  AUDIO_FEATURE.enabled = true;
  audioMock.reset();
});

describe('event mapping and initial volumes', () => {
  it('uses the approved starting volumes', () => {
    const players = createPlayers();
    createSoundFeedback(players);

    expect(SOUND_VOLUMES).toEqual({
      placement: 0.35,
      removal: 0.3,
      classicCompletion: 0.55,
      endlessCompletion: 0.45,
      rejected: 0.35,
    });
    expect(players.rejected.volume).toBe(0.35);
    expect(players.placement.volume).toBe(0.35);
    expect(players.removal.volume).toBe(0.3);
    expect(players.classicCompletion.volume).toBe(0.55);
    expect(players.endlessCompletion.volume).toBe(0.45);
  });

  it('maps each event to its own reusable player', async () => {
    const players = createPlayers();
    const feedback = createSoundFeedback(players);

    feedback.placement();
    await flush();
    expect(players.placement.play).toHaveBeenCalledTimes(1);
    expect(players.removal.play).not.toHaveBeenCalled();
    expect(players.classicCompletion.play).not.toHaveBeenCalled();
    expect(players.endlessCompletion.play).not.toHaveBeenCalled();

    feedback.removal();
    await flush();
    expect(players.removal.play).toHaveBeenCalledTimes(1);
    expect(players.placement.play).toHaveBeenCalledTimes(1);

    feedback.classicCompletion();
    await flush();
    expect(players.classicCompletion.play).toHaveBeenCalledTimes(1);
    expect(players.endlessCompletion.play).not.toHaveBeenCalled();

    feedback.endlessCompletion();
    await flush();
    expect(players.endlessCompletion.play).toHaveBeenCalledTimes(1);
  });

  it('rewinds and reuses the same player on a retrigger without pausing', async () => {
    const players = createPlayers();
    const feedback = createSoundFeedback(players);

    feedback.placement();
    await flush();
    feedback.placement();
    await flush();

    expect(players.placement.seekTo).toHaveBeenNthCalledWith(1, 0);
    expect(players.placement.seekTo).toHaveBeenNthCalledWith(2, 0);
    expect(players.placement.pause).not.toHaveBeenCalled();
    expect(players.placement.play).toHaveBeenCalledTimes(2);
    expect(players.removal.play).not.toHaveBeenCalled();
  });

  it('seeks to the start before playing on a normal trigger', async () => {
    const players = createPlayers();
    const feedback = createSoundFeedback(players);
    const order: string[] = [];

    players.placement.seekTo.mockImplementation(() => {
      order.push('seek');
      return Promise.resolve();
    });
    players.placement.play.mockImplementation(() => {
      order.push('play');
    });

    feedback.placement();
    await flush();

    expect(order).toEqual(['seek', 'play']);
    expect(players.placement.seekTo).toHaveBeenCalledWith(0);
    expect(players.placement.pause).not.toHaveBeenCalled();
  });

  it('drops the older play when the same sound retriggers during seek', async () => {
    const players = createPlayers();
    const feedback = createSoundFeedback(players);
    const first = deferred();
    players.placement.seekTo.mockReturnValueOnce(first.promise);

    feedback.placement();
    feedback.placement();
    await flush();
    expect(players.placement.play).toHaveBeenCalledTimes(1);

    first.resolve();
    await flush();
    expect(players.placement.play).toHaveBeenCalledTimes(1);
  });
});

describe('sound-enabled lifecycle', () => {
  it('plays nothing while disabled and does not queue events', async () => {
    const players = createPlayers();
    let enabled = false;
    const feedback = createSoundFeedback(players, { isEnabled: () => enabled });

    feedback.placement();
    feedback.removal();
    feedback.classicCompletion();
    feedback.endlessCompletion();
    await flush();

    expect(players.placement.seekTo).not.toHaveBeenCalled();
    expect(players.placement.play).not.toHaveBeenCalled();
    expect(players.removal.play).not.toHaveBeenCalled();
    expect(players.classicCompletion.play).not.toHaveBeenCalled();
    expect(players.endlessCompletion.play).not.toHaveBeenCalled();

    enabled = true;
    await flush();
    expect(players.placement.play).not.toHaveBeenCalled();
  });

  it('immediately pauses, rewinds and invalidates every player on stop', async () => {
    const players = createPlayers();
    const feedback = createSoundFeedback(players);

    feedback.classicCompletion();
    await flush();
    expect(players.classicCompletion.play).toHaveBeenCalledTimes(1);

    feedback.stop();

    for (const player of Object.values(players)) {
      expect(player.pause).toHaveBeenCalled();
      expect(player.seekTo).toHaveBeenCalledWith(0);
    }
    expect(players.classicCompletion.play).toHaveBeenCalledTimes(1);
  });

  it('never resumes an old sound after OFF -> ON', async () => {
    const players = createPlayers();
    let enabled = true;
    let generation = 0;
    const feedback = createSoundFeedback(players, {
      isEnabled: () => enabled,
      getGeneration: () => generation,
    });

    feedback.placement();
    await flush();
    expect(players.placement.play).toHaveBeenCalledTimes(1);

    enabled = false;
    generation += 1;
    feedback.stop();

    enabled = true;
    generation += 1;
    await flush();

    expect(players.placement.play).toHaveBeenCalledTimes(1);

    feedback.placement();
    await flush();
    expect(players.placement.play).toHaveBeenCalledTimes(2);
  });

  it('cannot start a pending seek that resolves after disabling', async () => {
    const players = createPlayers();
    let enabled = true;
    let generation = 0;
    const feedback = createSoundFeedback(players, {
      isEnabled: () => enabled,
      getGeneration: () => generation,
    });
    const pending = deferred();
    players.placement.seekTo.mockReturnValueOnce(pending.promise);

    feedback.placement();
    expect(players.placement.play).not.toHaveBeenCalled();

    enabled = false;
    generation += 1;
    feedback.stop();

    pending.resolve();
    await flush();

    expect(players.placement.play).not.toHaveBeenCalled();

    enabled = true;
    generation += 1;
    await flush();
    expect(players.placement.play).not.toHaveBeenCalled();
  });

  it('invalidates pending playback when only the generation changes', async () => {
    const players = createPlayers();
    let generation = 0;
    const feedback = createSoundFeedback(players, {
      isEnabled: () => true,
      getGeneration: () => generation,
    });
    const pending = deferred();
    players.removal.seekTo.mockReturnValueOnce(pending.promise);

    feedback.removal();
    generation += 1;
    pending.resolve();
    await flush();

    expect(players.removal.play).not.toHaveBeenCalled();
  });
});

describe('failure handling', () => {
  it('swallows synchronous playback exceptions', async () => {
    const players = createPlayers();
    players.placement.pause.mockImplementation(() => {
      throw new Error('sync pause');
    });
    players.placement.seekTo.mockImplementation(() => {
      throw new Error('sync seek');
    });
    players.placement.play.mockImplementation(() => {
      throw new Error('sync play');
    });
    const feedback = createSoundFeedback(players);

    expect(() => feedback.placement()).not.toThrow();
    expect(() => feedback.stop()).not.toThrow();
    await flush();
  });

  it('plays once after two rejected seeks without an unhandled rejection', async () => {
    const players = createPlayers();
    const unhandled = jest.fn();
    process.on('unhandledRejection', unhandled);

    try {
      players.placement.seekTo.mockReturnValue(Promise.reject(new Error('async seek')));
      const feedback = createSoundFeedback(players);

      expect(() => feedback.placement()).not.toThrow();
      await flush();

      expect(players.placement.seekTo).toHaveBeenCalledTimes(2);
      expect(players.placement.play).toHaveBeenCalledTimes(1);
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });

  it('retries a rejected seek exactly once and plays when the retry succeeds', async () => {
    const players = createPlayers();
    players.placement.seekTo
      .mockReturnValueOnce(Promise.reject(new Error('first seek')))
      .mockReturnValueOnce(Promise.resolve());
    const feedback = createSoundFeedback(players);

    feedback.placement();
    await flush();

    expect(players.placement.seekTo).toHaveBeenCalledTimes(2);
    expect(players.placement.play).toHaveBeenCalledTimes(1);
  });

  it('treats a synchronous seek exception as a failed seek and recovers', async () => {
    const players = createPlayers();
    players.placement.seekTo.mockImplementation(() => {
      throw new Error('sync seek');
    });
    const feedback = createSoundFeedback(players);

    expect(() => feedback.placement()).not.toThrow();
    await flush();

    expect(players.placement.seekTo).toHaveBeenCalledTimes(2);
    expect(players.placement.play).toHaveBeenCalledTimes(1);
  });

  it('does not retry or play a request that became stale during recovery', async () => {
    const players = createPlayers();
    const feedback = createSoundFeedback(players);
    const first = deferred();
    const second = deferred();
    players.placement.seekTo
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);

    feedback.placement();
    feedback.placement();

    first.reject(new Error('stale seek'));
    await flush();

    // The stale request neither retries nor plays.
    expect(players.placement.seekTo).toHaveBeenCalledTimes(2);
    expect(players.placement.play).not.toHaveBeenCalled();

    second.resolve();
    await flush();
    expect(players.placement.play).toHaveBeenCalledTimes(1);
  });

  it('does not play when sound is disabled before a failed seek settles', async () => {
    const players = createPlayers();
    let enabled = true;
    let generation = 0;
    const feedback = createSoundFeedback(players, {
      isEnabled: () => enabled,
      getGeneration: () => generation,
    });
    const pending = deferred();
    players.placement.seekTo.mockReturnValueOnce(pending.promise);

    feedback.placement();
    enabled = false;
    generation += 1;
    feedback.stop();

    pending.reject(new Error('seek after disable'));
    await flush();

    expect(players.placement.play).not.toHaveBeenCalled();
  });

  it('continues when assigning a volume throws', () => {
    const players = createPlayers();
    Object.defineProperty(players.removal, 'volume', {
      configurable: true,
      set() {
        throw new Error('volume failure');
      },
      get() {
        return 1;
      },
    });

    expect(() => createSoundFeedback(players)).not.toThrow();
  });

  it('ignores a failing audio-mode call and configures only once', async () => {
    await jest.isolateModulesAsync(async () => {
      const expo = require('expo-audio') as { setAudioModeAsync: jest.Mock };
      expo.setAudioModeAsync.mockImplementationOnce(() => {
        throw new Error('mode failure');
      });
      const audio = require('../../src/ui/audio') as typeof import('../../src/ui/audio');

      await expect(audio.ensureAudioMode()).resolves.toBeUndefined();
      await expect(audio.ensureAudioMode()).resolves.toBeUndefined();
      expect(expo.setAudioModeAsync).toHaveBeenCalledTimes(1);
    });
  });
});

describe('stop and unmount lifecycle', () => {
  it('does not play a pending seek that resolves after unmount', async () => {
    const { handle, mounted } = await renderProbe();
    let unmounted = false;

    try {
      const removalPlayer = audioMock.players[1]!;
      const pending = deferred();
      removalPlayer.seekTo.mockReturnValueOnce(pending.promise);

      handle.sound!.removal();
      expect(removalPlayer.play).not.toHaveBeenCalled();

      mounted.unmount();
      unmounted = true;

      pending.resolve();
      await flush();

      expect(removalPlayer.play).not.toHaveBeenCalled();
      expect(removalPlayer.remove).toHaveBeenCalledTimes(1);
    } finally {
      if (!unmounted) {
        mounted.unmount();
      }
    }
  });

  it('does not play a pending seek that rejects after unmount', async () => {
    const { handle, mounted } = await renderProbe();
    let unmounted = false;

    try {
      const removalPlayer = audioMock.players[1]!;
      const pending = deferred();
      removalPlayer.seekTo.mockReturnValueOnce(pending.promise);

      handle.sound!.removal();
      expect(removalPlayer.play).not.toHaveBeenCalled();

      mounted.unmount();
      unmounted = true;

      pending.reject(new Error('seek after unmount'));
      await flush();

      expect(removalPlayer.play).not.toHaveBeenCalled();
      expect(removalPlayer.remove).toHaveBeenCalledTimes(1);
    } finally {
      if (!unmounted) {
        mounted.unmount();
      }
    }
  });

  it('survives a synchronous pause failure and still rewinds every player', async () => {
    const players = createPlayers();
    for (const player of Object.values(players)) {
      player.pause.mockImplementation(() => {
        throw new Error('sync pause');
      });
    }
    const feedback = createSoundFeedback(players);
    const pending = deferred();
    players.removal.seekTo.mockReturnValueOnce(pending.promise);

    feedback.removal();

    expect(() => feedback.stop()).not.toThrow();

    for (const player of Object.values(players)) {
      expect(player.seekTo).toHaveBeenCalledWith(0);
    }

    pending.resolve();
    await flush();
    expect(players.removal.play).not.toHaveBeenCalled();
  });

  it('swallows asynchronous seek rejections from stop without an unhandled rejection', async () => {
    const players = createPlayers();
    for (const player of Object.values(players)) {
      player.seekTo.mockImplementation(() => Promise.reject(new Error('async stop seek')));
    }
    const feedback = createSoundFeedback(players);
    const unhandled = jest.fn();
    process.on('unhandledRejection', unhandled);

    try {
      expect(() => feedback.stop()).not.toThrow();
      await flush();

      expect(unhandled).not.toHaveBeenCalled();
      for (const player of Object.values(players)) {
        expect(player.seekTo).toHaveBeenCalledWith(0);
      }
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });
});

describe('audio mode', () => {
  it('configures the approved foreground-only mode exactly once', async () => {
    await jest.isolateModulesAsync(async () => {
      const expo = require('expo-audio') as { setAudioModeAsync: jest.Mock };
      const audio = require('../../src/ui/audio') as typeof import('../../src/ui/audio');

      await Promise.all([audio.ensureAudioMode(), audio.ensureAudioMode()]);

      expect(expo.setAudioModeAsync).toHaveBeenCalledTimes(1);
      expect(expo.setAudioModeAsync).toHaveBeenCalledWith(SOUND_AUDIO_MODE);
      expect(SOUND_AUDIO_MODE).toEqual({
        allowsRecording: false,
        interruptionMode: 'mixWithOthers',
        playsInSilentMode: false,
        shouldPlayInBackground: false,
      });
    });
  });

  it('survives a rejected audio-mode call', async () => {
    await jest.isolateModulesAsync(async () => {
      const expo = require('expo-audio') as { setAudioModeAsync: jest.Mock };
      expo.setAudioModeAsync.mockReturnValueOnce(Promise.reject(new Error('mode failure')));
      const audio = require('../../src/ui/audio') as typeof import('../../src/ui/audio');

      await expect(audio.ensureAudioMode()).resolves.toBeUndefined();
    });
  });

  it('re-exports the module-level helper used by the hook', async () => {
    await expect(ensureAudioMode()).resolves.toBeUndefined();
  });
});

describe('settings integration', () => {
  it('keeps the default-on fallback when no provider is mounted', async () => {
    const handle: SoundProbeHandle = { api: null, sound: null };
    const mounted = await renderTree(React.createElement(SoundProbe, { handle }));

    try {
      await flush();
      expect(handle.api!.settings.soundEnabled).toBe(true);

      handle.sound!.placement();
      await flush();
      expect(audioMock.players[0]!.play).toHaveBeenCalledTimes(1);
    } finally {
      mounted.unmount();
    }
  });

  it('applies the approved volumes and never creates per-event players', async () => {
    const { handle, mounted } = await renderProbe();

    try {
      expect(handle.api!.settings.soundEnabled).toBe(true);
      expect(audioMock.players).toHaveLength(5);
      expect(audioMock.players.map((player) => player.volume)).toEqual([
        0.35, 0.3, 0.55, 0.45, 0.35,
      ]);

      for (let event = 0; event < 5; event += 1) {
        handle.sound!.placement();
        handle.sound!.classicCompletion();
      }
      await flush();

      expect(audioMock.players).toHaveLength(5);
    } finally {
      mounted.unmount();
    }
  });

  it('keeps a stored OFF setting silent', async () => {
    const { handle, mounted } = await renderProbe({ soundEnabled: false });

    try {
      handle.sound!.placement();
      handle.sound!.removal();
      handle.sound!.classicCompletion();
      handle.sound!.endlessCompletion();
      await flush();

      for (const player of audioMock.players) {
        // The mount-time disable stop may rewind once; no event may play.
        expect(player.play).not.toHaveBeenCalled();
        expect(player.seekTo.mock.calls.length).toBeLessThanOrEqual(1);
      }
    } finally {
      mounted.unmount();
    }
  });

  it('stops active playback immediately and keeps it stopped after re-enabling', async () => {
    const { handle, mounted } = await renderProbe();

    try {
      const placementPlayer = audioMock.players[0]!;
      handle.sound!.placement();
      await flush();
      expect(placementPlayer.play).toHaveBeenCalledTimes(1);

      await act(async () => {
        handle.api!.setSoundEnabled(false);
      });
      await flush();

      expect(placementPlayer.pause).toHaveBeenCalled();
      expect(placementPlayer.seekTo).toHaveBeenCalledWith(0);

      await act(async () => {
        handle.api!.setSoundEnabled(true);
      });
      await flush();

      expect(placementPlayer.play).toHaveBeenCalledTimes(1);

      handle.sound!.placement();
      await flush();
      expect(placementPlayer.play).toHaveBeenCalledTimes(2);
    } finally {
      mounted.unmount();
    }
  });

  it('discards an in-flight seek completed after the setting turns off', async () => {
    const { handle, mounted } = await renderProbe();

    try {
      const removalPlayer = audioMock.players[1]!;
      const pending = deferred();
      removalPlayer.seekTo.mockReturnValueOnce(pending.promise);

      handle.sound!.removal();
      expect(removalPlayer.play).not.toHaveBeenCalled();

      await act(async () => {
        handle.api!.setSoundEnabled(false);
      });
      await flush();

      pending.resolve();
      await flush();

      expect(removalPlayer.play).not.toHaveBeenCalled();

      await act(async () => {
        handle.api!.setSoundEnabled(true);
      });
      await flush();
      expect(removalPlayer.play).not.toHaveBeenCalled();
    } finally {
      mounted.unmount();
    }
  });

  it('invalidates a pending seek synchronously inside the sound setter', async () => {
    const { handle, mounted } = await renderProbe();

    try {
      const removalPlayer = audioMock.players[1]!;
      const pending = deferred();
      removalPlayer.seekTo.mockReturnValueOnce(pending.promise);

      handle.sound!.removal();
      expect(removalPlayer.play).not.toHaveBeenCalled();

      act(() => {
        handle.api!.setSoundEnabled(false);

        // The stop ran inside the setter, before React rendered the new value.
        expect(removalPlayer.pause).toHaveBeenCalled();
        expect(removalPlayer.seekTo).toHaveBeenLastCalledWith(0);
        expect(handle.api!.settings.soundEnabled).toBe(true);
      });

      pending.resolve();
      await flush();
      expect(removalPlayer.play).not.toHaveBeenCalled();

      // Re-enabling lifts the gate without reviving the old seek.
      await act(async () => {
        handle.api!.setSoundEnabled(true);
      });
      await flush();
      expect(removalPlayer.play).not.toHaveBeenCalled();

      // New events after ON play normally.
      handle.sound!.removal();
      await flush();
      expect(removalPlayer.play).toHaveBeenCalledTimes(1);
    } finally {
      mounted.unmount();
    }
  });

  it('keeps a batched OFF -> ON transition from reviving a pending seek', async () => {
    const { handle, mounted } = await renderProbe();

    try {
      const removalPlayer = audioMock.players[1]!;
      const pending = deferred();
      removalPlayer.seekTo.mockReturnValueOnce(pending.promise);

      handle.sound!.removal();

      act(() => {
        handle.api!.setSoundEnabled(false);
        handle.api!.setSoundEnabled(true);
      });
      expect(removalPlayer.pause).toHaveBeenCalled();

      pending.resolve();
      await flush();
      expect(removalPlayer.play).not.toHaveBeenCalled();

      handle.sound!.removal();
      await flush();
      expect(removalPlayer.play).toHaveBeenCalledTimes(1);
    } finally {
      mounted.unmount();
    }
  });

  it('invalidates a pending seek when hydration loads a persisted OFF value', async () => {
    let resolveLoad!: (value: string | null) => void;
    const loadPromise = new Promise<string | null>((resolve) => {
      resolveLoad = resolve;
    });
    const storage: KeyValueStorage = {
      getItem: () => loadPromise,
      setItem: async () => undefined,
      removeItem: async () => undefined,
    };
    const handle: SoundProbeHandle = { api: null, sound: null };
    const mounted = await renderTree(
      React.createElement(SettingsProvider, {
        storage,
        children: React.createElement(SoundProbe, { handle }),
      }),
    );

    try {
      const removalPlayer = audioMock.players[1]!;
      const pending = deferred();
      removalPlayer.seekTo.mockReturnValueOnce(pending.promise);

      // Before hydration the gate still reflects the default ON value.
      handle.sound!.removal();
      expect(removalPlayer.play).not.toHaveBeenCalled();

      // Hydration commits a persisted OFF record through the same synchronous
      // notification path, stopping the pending playback before it resolves.
      resolveLoad(serializeSettings(settingsRecord({ soundEnabled: false })));
      await flush();

      expect(handle.api!.settings.soundEnabled).toBe(false);
      expect(removalPlayer.pause).toHaveBeenCalled();
      expect(removalPlayer.seekTo).toHaveBeenLastCalledWith(0);

      pending.resolve();
      await flush();
      expect(removalPlayer.play).not.toHaveBeenCalled();
    } finally {
      mounted.unmount();
    }
  });

  it('keeps sound independent from the haptics setting', async () => {
    const { handle, mounted } = await renderProbe({ hapticsEnabled: false });

    try {
      handle.sound!.removal();
      await flush();
      expect(audioMock.players[1]!.play).toHaveBeenCalledTimes(1);
    } finally {
      mounted.unmount();
    }
  });

  it('keeps sound working while Reduced Motion is enabled', async () => {
    const reduceMotion = AccessibilityInfo.isReduceMotionEnabled as unknown as jest.Mock;
    reduceMotion.mockResolvedValue(true);
    const { handle, mounted } = await renderProbe();

    try {
      await flush();
      handle.sound!.placement();
      await flush();
      expect(audioMock.players[0]!.play).toHaveBeenCalledTimes(1);
    } finally {
      reduceMotion.mockResolvedValue(false);
      mounted.unmount();
    }
  });

  it('plays on web and swallows platform/autoplay failures', async () => {
    const original = Platform.OS;
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' });

    try {
      const { handle, mounted } = await renderProbe();

      try {
        handle.sound!.placement();
        await flush();
        expect(audioMock.players[0]!.play).toHaveBeenCalledTimes(1);

        audioMock.players[0]!.play.mockImplementation(() => {
          throw new Error('autoplay blocked');
        });
        expect(() => handle.sound!.placement()).not.toThrow();
        await flush();
      } finally {
        mounted.unmount();
      }
    } finally {
      Object.defineProperty(Platform, 'OS', { configurable: true, value: original });
    }
  });

  it('releases all players on unmount', async () => {
    const { mounted } = await renderProbe();
    const players = [...audioMock.players];

    mounted.unmount();

    expect(players).toHaveLength(5);
    for (const player of players) {
      expect(player.remove).toHaveBeenCalledTimes(1);
    }
  });
});

interface RemovalState {
  readonly count: number;
  readonly feedback: SoundFeedback;
}

class Store<T> {
  private current: T;
  private readonly listeners = new Set<() => void>();

  constructor(initial: T) {
    this.current = initial;
  }

  get = (): T => this.current;

  set = (next: T): void => {
    this.current = next;
    for (const listener of this.listeners) {
      listener();
    }
  };

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
}

function useStoreValue<T>(store: Store<T>): T {
  const [value, setValue] = React.useState<T>(store.get());

  React.useEffect(() => {
    setValue(store.get());
    return store.subscribe(() => setValue(store.get()));
  }, [store]);

  return value;
}

function RemovalProbe({ store }: { readonly store: Store<RemovalState> }): null {
  const value = useStoreValue(store);
  useRemovalCountSound(value.count, value.feedback);
  return null;
}

function fakeFeedback() {
  return {
    placement: jest.fn(),
    removal: jest.fn(),
    classicCompletion: jest.fn(),
    endlessCompletion: jest.fn(),
    rejected: jest.fn(),
    stop: jest.fn(),
  };
}

describe('removal count sound', () => {
  it('does not fire for an initial non-zero count', async () => {
    const feedback = fakeFeedback();
    const store = new Store<RemovalState>({ count: 2, feedback });
    const mounted = await renderTree(React.createElement(RemovalProbe, { store }));

    try {
      await flush();
      expect(feedback.removal).not.toHaveBeenCalled();
    } finally {
      mounted.unmount();
    }
  });

  it('fires exactly once per committed increase and never for unchanged values', async () => {
    const feedback = fakeFeedback();
    const store = new Store<RemovalState>({ count: 0, feedback });
    const mounted = await renderTree(React.createElement(RemovalProbe, { store }));

    try {
      await act(async () => {
        store.set({ count: 1, feedback });
      });
      expect(feedback.removal).toHaveBeenCalledTimes(1);

      await act(async () => {
        store.set({ count: 1, feedback });
      });
      expect(feedback.removal).toHaveBeenCalledTimes(1);

      await act(async () => {
        store.set({ count: 2, feedback });
      });
      expect(feedback.removal).toHaveBeenCalledTimes(2);
    } finally {
      mounted.unmount();
    }
  });

  it('does not fire on a decrease or a reset', async () => {
    const feedback = fakeFeedback();
    const store = new Store<RemovalState>({ count: 3, feedback });
    const mounted = await renderTree(React.createElement(RemovalProbe, { store }));

    try {
      await flush();
      await act(async () => {
        store.set({ count: 2, feedback });
      });
      await act(async () => {
        store.set({ count: 0, feedback });
      });
      expect(feedback.removal).not.toHaveBeenCalled();
    } finally {
      mounted.unmount();
    }
  });

  it('stays silent for a started but cancelled removal', async () => {
    const feedback = fakeFeedback();
    const store = new Store<RemovalState>({ count: 0, feedback });
    const mounted = await renderTree(React.createElement(RemovalProbe, { store }));

    try {
      const started = startRemoval(
        createRemovalSession(),
        [{ rect: { row: 0, col: 0, width: 1, height: 2 }, colorIndex: 0 }],
        { row: 0, col: 0 },
      );
      expect(started.pending).not.toBeNull();
      cancelRemoval(started.session);

      await flush();
      expect(feedback.removal).not.toHaveBeenCalled();

      // Only the committed count may produce the sound.
      await act(async () => {
        store.set({ count: 1, feedback });
      });
      expect(feedback.removal).toHaveBeenCalledTimes(1);
    } finally {
      mounted.unmount();
    }
  });

  it('advances the baseline while disabled and never replays after re-enabling', async () => {
    const players = createPlayers();
    let enabled = false;
    let generation = 0;
    const feedback = createSoundFeedback(players, {
      isEnabled: () => enabled,
      getGeneration: () => generation,
    });
    const store = new Store<RemovalState>({ count: 0, feedback });
    const mounted = await renderTree(React.createElement(RemovalProbe, { store }));

    try {
      await act(async () => {
        store.set({ count: 1, feedback });
      });
      await flush();
      expect(players.removal.play).not.toHaveBeenCalled();

      enabled = true;
      generation += 1;
      await act(async () => {
        store.set({ count: 1, feedback });
      });
      await flush();
      expect(players.removal.play).not.toHaveBeenCalled();

      await act(async () => {
        store.set({ count: 2, feedback });
      });
      await flush();
      expect(players.removal.play).toHaveBeenCalledTimes(1);
    } finally {
      mounted.unmount();
    }
  });
});

describe('release audio switch', () => {
  beforeEach(() => {
    AUDIO_FEATURE.enabled = false;
  });

  afterEach(() => {
    AUDIO_FEATURE.enabled = true;
  });

  it('blocks every sound category while disabled', async () => {
    const players = createPlayers();
    const feedback = createSoundFeedback(players);

    feedback.placement();
    feedback.removal();
    feedback.classicCompletion();
    feedback.endlessCompletion();
    await flush();

    for (const player of Object.values(players)) {
      expect(player.play).not.toHaveBeenCalled();
      expect(player.seekTo).not.toHaveBeenCalled();
    }
  });

  it('cannot be bypassed by repeated gameplay events', async () => {
    const players = createPlayers();
    const feedback = createSoundFeedback(players);

    for (let event = 0; event < 5; event += 1) {
      feedback.placement();
      feedback.removal();
      feedback.classicCompletion();
      feedback.endlessCompletion();
    }
    await flush();

    for (const player of Object.values(players)) {
      expect(player.play).not.toHaveBeenCalled();
    }
  });

  it('keeps the gameplay-facing hook silent while disabled', async () => {
    const { handle, mounted } = await renderProbe();

    try {
      handle.sound!.placement();
      handle.sound!.removal();
      handle.sound!.classicCompletion();
      handle.sound!.endlessCompletion();
      await flush();

      for (const player of audioMock.players) {
        expect(player.play).not.toHaveBeenCalled();
      }
    } finally {
      mounted.unmount();
    }
  });

  it('still stops and rewinds every player while disabled', () => {
    const players = createPlayers();
    const feedback = createSoundFeedback(players);

    feedback.stop();

    for (const player of Object.values(players)) {
      expect(player.pause).toHaveBeenCalledTimes(1);
      expect(player.seekTo).toHaveBeenCalledWith(0);
    }
  });

  it('restores playback when the switch is enabled again', async () => {
    AUDIO_FEATURE.enabled = true;
    const players = createPlayers();
    const feedback = createSoundFeedback(players);

    feedback.placement();
    await flush();

    expect(players.placement.play).toHaveBeenCalledTimes(1);
  });
});
