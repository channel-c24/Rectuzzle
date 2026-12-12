import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import { useEffect, useRef, useState } from 'react';

import { useSettings } from '../settings/SettingsProvider';
import { AUDIO_FEATURE } from './audioFeature';
import classicCompletionSound from '../../assets/sounds/rectuzzle_complete.wav';
import endlessCompletionSound from '../../assets/sounds/rectuzzle_endless_complete.wav';
import placementSound from '../../assets/sounds/rectuzzle_place.wav';
import removalSound from '../../assets/sounds/minimize_002.wav';
import rejectedSound from '../../assets/sounds/rectuzzle_reject.wav';

/**
 * Approved starting volumes. They are intentionally quiet: these are short UI
 * sounds that must sit under any music the user is already playing.
 */
export const SOUND_VOLUMES = {
  placement: 0.3,
  removal: 0.3,
  classicCompletion: 0.4,
  endlessCompletion: 0.35,
  rejected: 0.3,
} as const;

/**
 * Foreground-only sound-effect session: respect the iOS silent switch, avoid
 * interrupting other audio, and never keep playing in the background.
 */
export const SOUND_AUDIO_MODE = {
  allowsRecording: false,
  interruptionMode: 'mixWithOthers',
  playsInSilentMode: false,
  shouldPlayInBackground: false,
} as const;

/** The subset of `expo-audio`'s player used by the feedback layer. */
export interface SoundPlayer {
  volume: number;
  play: () => void;
  pause: () => void;
  seekTo: (seconds: number) => Promise<void>;
}

export interface SoundPlayers {
  readonly placement: SoundPlayer;
  readonly removal: SoundPlayer;
  readonly classicCompletion: SoundPlayer;
  readonly endlessCompletion: SoundPlayer;
  readonly rejected: SoundPlayer;
}

export interface SoundFeedback {
  readonly placement: () => void;
  readonly removal: () => void;
  readonly classicCompletion: () => void;
  readonly endlessCompletion: () => void;
  /** A rejected (invalid) rectangle placement. */
  readonly rejected: () => void;
  /** Pauses and rewinds every player, permanently invalidating pending plays. */
  readonly stop: () => void;
}

export interface SoundFeedbackOptions {
  readonly isEnabled?: () => boolean;
  readonly getGeneration?: () => number;
}

const SOUND_KINDS = [
  'placement',
  'removal',
  'classicCompletion',
  'endlessCompletion',
  'rejected',
] as const;

type SoundKind = (typeof SOUND_KINDS)[number];

function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { then?: unknown }).then === 'function'
  );
}

/**
 * Builds the sound-effect API over fixed, reusable players.
 *
 * Correctness details that matter here:
 * - `isEnabled` is read at call time and again after the asynchronous
 *   `seekTo(0)` resolves, so a playback that started before the setting was
 *   turned off can never begin afterwards.
 * - `getGeneration` changes on every settings transition, which keeps an
 *   OFF -> ON flip from resurrecting a stale operation.
 * - Each player has a monotonic token. A retrigger of the same sound bumps its
 *   token, so the older seek cannot call `play` after the newer one.
 * - A failed `seekTo(0)` is retried once; if that also fails, playback is still
 *   attempted so a transient seek failure cannot silently drop the sound.
 * - Everything is guarded: audio is cosmetic and must never break gameplay.
 */
export function createSoundFeedback(
  players: SoundPlayers,
  options: SoundFeedbackOptions = {},
): SoundFeedback {
  const isEnabled = options.isEnabled ?? (() => true);
  const getGeneration = options.getGeneration ?? (() => 0);

  const tokens: Record<SoundKind, number> = {
    placement: 0,
    removal: 0,
    classicCompletion: 0,
    endlessCompletion: 0,
    rejected: 0,
  };

  // `stop` bumps this epoch as well as the per-player tokens, so even a caller
  // without a generation token gets stale-playback invalidation.
  let epoch = 0;

  for (const kind of SOUND_KINDS) {
    try {
      players[kind].volume = SOUND_VOLUMES[kind];
    } catch {
      // A player that cannot take a volume must not crash startup.
    }
  }

  function trigger(kind: SoundKind): void {
    // Central release gate: no gameplay event can bypass it. `stop` below is
    // intentionally still allowed so audio can always be silenced.
    if (!AUDIO_FEATURE.enabled) {
      return;
    }

    if (!isEnabled()) {
      return;
    }

    const player = players[kind];
    const generation = getGeneration();
    const currentEpoch = epoch;
    const token = (tokens[kind] += 1);

    const stillCurrent = (): boolean =>
      isEnabled() &&
      getGeneration() === generation &&
      epoch === currentEpoch &&
      tokens[kind] === token;

    const playIfCurrent = (): void => {
      if (!stillCurrent()) {
        return;
      }
      try {
        player.play();
      } catch {
        // Cosmetic failure only.
      }
    };

    // Rewind the reusable player. Seeking while playing restarts in place, so
    // no pause is needed and the audio session is not torn down between
    // consecutive sounds.
    //
    // A failed seek is retried once. If that also fails, playback is still
    // attempted so a transient seek failure cannot silently drop the sound.
    // Every playback is gated on `stillCurrent`, so a newer request, a sound
    // OFF transition, or unmount can never resurrect this one.
    const seek = (isRetry: boolean): void => {
      if (!stillCurrent()) {
        return;
      }

      const onFailure = (): void => {
        if (!stillCurrent()) {
          return;
        }
        if (!isRetry) {
          seek(true);
          return;
        }
        playIfCurrent();
      };

      try {
        const seeking = player.seekTo(0);
        if (isPromiseLike(seeking)) {
          void Promise.resolve(seeking).then(playIfCurrent, onFailure);
        } else {
          playIfCurrent();
        }
      } catch {
        onFailure();
      }
    };

    seek(false);
  }

  function stop(): void {
    epoch += 1;

    for (const kind of SOUND_KINDS) {
      tokens[kind] += 1;
      const player = players[kind];

      try {
        player.pause();
      } catch {
        // Ignore: stopping is best-effort but always attempted.
      }

      try {
        const seeking = player.seekTo(0);
        if (isPromiseLike(seeking)) {
          void seeking.then(undefined, () => undefined);
        }
      } catch {
        // Ignore.
      }
    }
  }

  return {
    placement: () => trigger('placement'),
    removal: () => trigger('removal'),
    classicCompletion: () => trigger('classicCompletion'),
    endlessCompletion: () => trigger('endlessCompletion'),
    rejected: () => trigger('rejected'),
    stop,
  };
}

let audioModePromise: Promise<void> | null = null;

/**
 * Configures the audio session once per app process. Failures are swallowed:
 * sound effects are cosmetic and must never break gameplay.
 */
export function ensureAudioMode(): Promise<void> {
  if (audioModePromise === null) {
    try {
      audioModePromise = Promise.resolve(setAudioModeAsync(SOUND_AUDIO_MODE)).catch(
        () => undefined,
      );
    } catch {
      audioModePromise = Promise.resolve();
    }
  }

  return audioModePromise;
}

/**
 * The gameplay-facing sound API, gated by the release switch and the live
 * Sound Effects setting.
 *
 * While `AUDIO_FEATURE.enabled` is false, every trigger is a no-op, no source
 * is loaded, and the audio session is never configured. When the switch is
 * true, the existing behavior applies:
 *
 * The gate is stable for the component lifetime. Settings transitions are
 * delivered synchronously by the settings store, before React renders or runs
 * passive effects: every `soundEnabled` transition bumps the gate generation so
 * pending asynchronous playback is invalidated immediately, and disabling also
 * pauses and rewinds all players. Enabling again only lifts the gate; it never
 * resumes or replays anything.
 */
export function useSoundFeedback(): SoundFeedback {
  const { settings, subscribeSettings } = useSettings();

  // While the release switch is off, no source is loaded into any player. This
  // is defense in depth: even a bypassed trigger has nothing to play, and no
  // audio asset or session work happens. Flipping the switch restores the
  // existing sources with no other change.
  const placementPlayer = useAudioPlayer(AUDIO_FEATURE.enabled ? placementSound : null);
  const removalPlayer = useAudioPlayer(AUDIO_FEATURE.enabled ? removalSound : null);
  const classicCompletionPlayer = useAudioPlayer(
    AUDIO_FEATURE.enabled ? classicCompletionSound : null,
  );
  const endlessCompletionPlayer = useAudioPlayer(
    AUDIO_FEATURE.enabled ? endlessCompletionSound : null,
  );
  const rejectedPlayer = useAudioPlayer(AUDIO_FEATURE.enabled ? rejectedSound : null);

  // Seeded from the render value; the subscription's immediate callback then
  // synchronizes the gate with the authoritative settings ref.
  const gateRef = useRef({ enabled: settings.soundEnabled, generation: 0 });
  const gate = gateRef.current;

  const [feedback] = useState(() =>
    createSoundFeedback(
      {
        placement: placementPlayer,
        removal: removalPlayer,
        classicCompletion: classicCompletionPlayer,
        endlessCompletion: endlessCompletionPlayer,
        rejected: rejectedPlayer,
      },
      {
        isEnabled: () => gate.enabled,
        getGeneration: () => gate.generation,
      },
    ),
  );

  useEffect(() => {
    if (!AUDIO_FEATURE.enabled) {
      return;
    }
    void ensureAudioMode();
  }, []);

  // Settings transitions arrive synchronously from the settings store, so a
  // pending seek cannot resume and a playing sound stops before React commits.
  useEffect(
    () =>
      subscribeSettings((next) => {
        if (gate.enabled === next.soundEnabled) {
          return;
        }

        gate.enabled = next.soundEnabled;
        gate.generation += 1;

        if (!next.soundEnabled) {
          feedback.stop();
        }
      }),
    [feedback, gate, subscribeSettings],
  );

  // Players are released by useAudioPlayer on unmount; stop them first so a
  // short sound does not keep playing while the screen is torn down.
  useEffect(
    () => () => {
      feedback.stop();
    },
    [feedback],
  );

  return feedback;
}

/**
 * Emits one removal sound per committed removal-count increase.
 *
 * The first observed value is the baseline, so mounting with an existing count
 * never fires. The baseline advances on every change, including decreases and
 * increases that happen while sound is disabled, so nothing is replayed when
 * the setting is turned back on.
 */
export function useRemovalCountSound(count: number, feedback: SoundFeedback): void {
  const previousRef = useRef(count);

  useEffect(() => {
    const previous = previousRef.current;
    previousRef.current = count;

    if (count > previous) {
      feedback.removal();
    }
  }, [count, feedback]);
}
