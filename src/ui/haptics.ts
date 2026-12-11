import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { useSettings } from '../settings/SettingsProvider';

/**
 * Spacing between the two rejection pulses. The pair of rigid taps is what
 * makes a rejected placement distinguishable from an accepted one.
 */
export const REJECTION_PULSE_GAP_MS = 110;

/**
 * Every gameplay haptic event in the app. UI code never imports `expo-haptics`
 * and never decides on its own whether haptics are enabled.
 */
export interface HapticFeedback {
  /** An accepted rectangle placement: one Light impact. */
  readonly placementAccepted: () => void;
  /**
   * A rejected placement: two Rigid impacts `REJECTION_PULSE_GAP_MS` apart.
   * Returns a cancel function so an unmount can drop the pending second pulse.
   */
  readonly placementRejected: () => () => void;
  /** A committed rectangle removal: one Medium impact. */
  readonly removal: () => void;
  /** A completed Classic puzzle: the Success notification pattern. */
  readonly classicCompletion: () => void;
}

/**
 * Builds the haptic API.
 *
 * `isEnabled` is read at call time (including when a delayed pulse fires) and
 * `getGeneration` invalidates delayed pulses scheduled before a settings
 * change. A generation token is required rather than an enabled check alone:
 * turning haptics off and back on inside the rejection window must still drop
 * the old pulse instead of resurrecting it.
 */
export function createHapticFeedback(
  isEnabled: () => boolean,
  getGeneration: () => number = () => 0,
): HapticFeedback {
  function run(call: () => Promise<void>): void {
    if (Platform.OS === 'web' || !isEnabled()) {
      return;
    }

    try {
      const result = call();
      if (result !== undefined && typeof result.catch === 'function') {
        void result.catch(() => undefined);
      }
    } catch {
      // Haptics are cosmetic: a failure must never break gameplay.
    }
  }

  function pulse(style: Haptics.ImpactFeedbackStyle): void {
    run(() => Haptics.impactAsync(style));
  }

  return {
    placementAccepted() {
      pulse(Haptics.ImpactFeedbackStyle.Light);
    },

    placementRejected() {
      if (Platform.OS === 'web' || !isEnabled()) {
        return () => undefined;
      }

      const generation = getGeneration();
      pulse(Haptics.ImpactFeedbackStyle.Rigid);

      const timer = setTimeout(() => {
        // Any settings transition bumps the generation, so an OFF -> ON flip
        // inside this window permanently invalidates the old second pulse.
        if (getGeneration() !== generation) {
          return;
        }
        pulse(Haptics.ImpactFeedbackStyle.Rigid);
      }, REJECTION_PULSE_GAP_MS);

      return () => clearTimeout(timer);
    },

    removal() {
      pulse(Haptics.ImpactFeedbackStyle.Medium);
    },

    classicCompletion() {
      run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
    },
  };
}

interface HapticGate {
  enabled: boolean;
  generation: number;
}

/**
 * The gameplay-facing haptic API, gated by the live Haptics setting.
 *
 * The gate object is stable for the lifetime of the component, so the returned
 * API keeps a stable identity while still observing the current setting. Any
 * transition of `hapticsEnabled` bumps the generation, which invalidates
 * delayed pulses scheduled under the previous value.
 */
export function useHapticFeedback(): HapticFeedback {
  const { settings } = useSettings();
  const enabled = settings.hapticsEnabled;

  const gateRef = useRef<HapticGate>({ enabled, generation: 0 });
  const gate = gateRef.current;

  if (gate.enabled !== enabled) {
    gate.enabled = enabled;
    gate.generation += 1;
  }

  const [feedback] = useState(() =>
    createHapticFeedback(
      () => gate.enabled,
      () => gate.generation,
    ),
  );

  return feedback;
}

/**
 * Emits Medium feedback when a committed removal count increases.
 *
 * The first observed value is the baseline, so mounting a board that already
 * has removals never fires. The baseline advances on every change, including
 * decreases/resets and increases that happen while haptics are disabled, so a
 * muted removal is never replayed after haptics is turned back on.
 */
export function useRemovalCountHaptic(count: number, haptics: HapticFeedback): void {
  const previousRef = useRef(count);

  useEffect(() => {
    const previous = previousRef.current;
    previousRef.current = count;

    if (count > previous) {
      haptics.removal();
    }
  }, [count, haptics]);
}
