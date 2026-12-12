import * as ExpoAudio from 'expo-audio';
import * as React from 'react';
import { act } from 'react';

import { SettingsProvider, useSettings } from '../../src/settings/SettingsProvider';
import type { SettingsApi } from '../../src/settings/useSettings';
import type { KeyValueStorage } from '../../src/storage/keyValue';
import { AUDIO_FEATURE } from '../../src/ui/audioFeature';
import { Button } from '../../src/ui/components/Button';
import { UI_SOUND_VOLUMES, UiSoundProvider, createUiSounds } from '../../src/ui/uiSounds';
import { findByTestID, press, renderTree } from '../support/testRenderer';

interface MockPlayer {
  volume: number;
  readonly play: jest.Mock;
  readonly pause: jest.Mock;
}

const audioMock = (
  ExpoAudio as unknown as { __audioMock: { players: MockPlayer[]; reset: () => void } }
).__audioMock;

class MemoryStorage implements KeyValueStorage {
  readonly values = new Map<string, string>();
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

async function flush(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

function makePlayer() {
  return { volume: 1, play: jest.fn(), pause: jest.fn(), seekTo: jest.fn(() => Promise.resolve()) };
}

beforeEach(() => {
  AUDIO_FEATURE.enabled = true;
  audioMock.reset();
});

afterAll(() => {
  AUDIO_FEATURE.enabled = true;
});

describe('createUiSounds', () => {
  it('sets quiet volumes and plays each sound on its own player', async () => {
    const players = { tap: makePlayer(), timeUp: makePlayer() };
    const sounds = createUiSounds(players, () => true);

    expect(players.tap.volume).toBe(UI_SOUND_VOLUMES.tap);
    expect(players.timeUp.volume).toBe(UI_SOUND_VOLUMES.timeUp);

    sounds.tap();
    await flush();
    expect(players.tap.play).toHaveBeenCalledTimes(1);
    expect(players.timeUp.play).not.toHaveBeenCalled();

    sounds.timeUp();
    await flush();
    expect(players.timeUp.play).toHaveBeenCalledTimes(1);
  });

  it('stays silent when the sound setting is off', async () => {
    const players = { tap: makePlayer(), timeUp: makePlayer() };
    const sounds = createUiSounds(players, () => false);

    sounds.tap();
    sounds.timeUp();
    await flush();

    expect(players.tap.play).not.toHaveBeenCalled();
    expect(players.timeUp.play).not.toHaveBeenCalled();
  });

  it('stays silent while the release audio switch is off', async () => {
    AUDIO_FEATURE.enabled = false;
    const players = { tap: makePlayer(), timeUp: makePlayer() };
    createUiSounds(players, () => true).tap();
    await flush();

    expect(players.tap.play).not.toHaveBeenCalled();
  });

  it('never starts a sound turned off during the rewind', async () => {
    let enabled = true;
    const players = { tap: makePlayer(), timeUp: makePlayer() };
    const sounds = createUiSounds(players, () => enabled);

    sounds.tap();
    enabled = false;
    await flush();

    expect(players.tap.play).not.toHaveBeenCalled();
  });
});

describe('Button tap sound', () => {
  const handle: { api: SettingsApi | null } = { api: null };

  function Probe(): null {
    handle.api = useSettings();
    return null;
  }

  async function renderButton(onPress: () => void) {
    return renderTree(
      React.createElement(SettingsProvider, {
        storage: new MemoryStorage(),
        children: React.createElement(
          UiSoundProvider,
          null,
          React.createElement(Probe),
          React.createElement(Button, { label: 'Go', onPress, testID: 'go' }),
        ),
      }),
    );
  }

  it('plays the tap sound and still calls onPress', async () => {
    const onPress = jest.fn();
    const mounted = await renderButton(onPress);
    await flush();

    try {
      await press(findByTestID(mounted.container, 'go'));
      await flush();

      expect(onPress).toHaveBeenCalledTimes(1);
      expect(audioMock.players[0]!.play).toHaveBeenCalledTimes(1);
      expect(audioMock.players[1]!.play).not.toHaveBeenCalled();
    } finally {
      mounted.unmount();
    }
  });

  it('is silent after the player turns sound effects off', async () => {
    const onPress = jest.fn();
    const mounted = await renderButton(onPress);
    await flush();

    try {
      await act(async () => {
        handle.api!.setSoundEnabled(false);
      });
      await press(findByTestID(mounted.container, 'go'));
      await flush();

      expect(onPress).toHaveBeenCalledTimes(1);
      expect(audioMock.players[0]!.play).not.toHaveBeenCalled();
    } finally {
      mounted.unmount();
    }
  });

  it('works silently without a provider', async () => {
    const onPress = jest.fn();
    const mounted = await renderTree(
      React.createElement(Button, { label: 'Go', onPress, testID: 'go' }),
    );

    try {
      await press(findByTestID(mounted.container, 'go'));
      expect(onPress).toHaveBeenCalledTimes(1);
      expect(audioMock.players).toHaveLength(0);
    } finally {
      mounted.unmount();
    }
  });
});
