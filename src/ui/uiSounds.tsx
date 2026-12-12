import { useAudioPlayer } from 'expo-audio';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

import { useSettings } from '../settings/SettingsProvider';
import { ensureAudioMode, type SoundPlayer } from './audio';
import { AUDIO_FEATURE } from './audioFeature';
import tapSound from '../../assets/sounds/rectuzzle_tap.wav';
import timeUpSound from '../../assets/sounds/rectuzzle_timeup.wav';

/** Quiet by design: a tap sound plays on every button press. */
export const UI_SOUND_VOLUMES = {
  tap: 0.25,
  timeUp: 0.5,
} as const;

export interface UiSounds {
  /** A button / tile press. */
  readonly tap: () => void;
  /** The Endless timer reached zero. */
  readonly timeUp: () => void;
}

const SILENT: UiSounds = { tap: () => undefined, timeUp: () => undefined };

export const UiSoundContext = createContext<UiSounds>(SILENT);

/**
 * Builds app-wide sounds over two reusable players. `isEnabled` is read at
 * call time and again after the rewind resolves, so turning sound off can
 * never let an already-requested sound start. Audio is cosmetic: every call
 * is guarded so it can never break gameplay.
 */
export function createUiSounds(
  players: { readonly tap: SoundPlayer; readonly timeUp: SoundPlayer },
  isEnabled: () => boolean,
): UiSounds {
  for (const kind of ['tap', 'timeUp'] as const) {
    try {
      players[kind].volume = UI_SOUND_VOLUMES[kind];
    } catch {
      // Ignore.
    }
  }

  function trigger(player: SoundPlayer): void {
    if (!AUDIO_FEATURE.enabled || !isEnabled()) {
      return;
    }
    const play = (): void => {
      if (!isEnabled()) {
        return;
      }
      try {
        player.play();
      } catch {
        // Cosmetic failure only.
      }
    };
    try {
      void Promise.resolve(player.seekTo(0)).then(play, play);
    } catch {
      play();
    }
  }

  return {
    tap: () => trigger(players.tap),
    timeUp: () => trigger(players.timeUp),
  };
}

/** Owns the app-wide tap and time-up players, gated by the Sound setting. */
export function UiSoundProvider({ children }: { readonly children: ReactNode }) {
  const { settings, subscribeSettings } = useSettings();
  const tapPlayer = useAudioPlayer(AUDIO_FEATURE.enabled ? tapSound : null);
  const timeUpPlayer = useAudioPlayer(AUDIO_FEATURE.enabled ? timeUpSound : null);

  const enabledRef = useRef(settings.soundEnabled);
  const [sounds] = useState(() =>
    createUiSounds({ tap: tapPlayer, timeUp: timeUpPlayer }, () => enabledRef.current),
  );

  useEffect(() => {
    if (AUDIO_FEATURE.enabled) {
      void ensureAudioMode();
    }
  }, []);

  useEffect(
    () =>
      subscribeSettings((next) => {
        enabledRef.current = next.soundEnabled;
        if (!next.soundEnabled) {
          for (const player of [tapPlayer, timeUpPlayer]) {
            try {
              player.pause();
            } catch {
              // Ignore.
            }
          }
        }
      }),
    [subscribeSettings, tapPlayer, timeUpPlayer],
  );

  return <UiSoundContext.Provider value={sounds}>{children}</UiSoundContext.Provider>;
}

/** Silent outside a provider, so isolated components and tests need no setup. */
export function useUiSounds(): UiSounds {
  return useContext(UiSoundContext);
}

/** Wraps a press handler so it plays the tap sound first. */
export function useTapHandler<A extends unknown[]>(
  handler: ((...args: A) => void) | undefined,
): ((...args: A) => void) | undefined {
  const { tap } = useUiSounds();
  if (handler === undefined) {
    return undefined;
  }
  return (...args: A) => {
    tap();
    handler(...args);
  };
}
