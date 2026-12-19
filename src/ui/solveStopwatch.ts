import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';

/**
 * Measures how long a Classic level is actively played. Classic shows no
 * timer; this only feeds the best times on the Statistics screen. Time while
 * paused (app in background, an ad on screen) is not counted.
 */
export interface Stopwatch {
  pause(): void;
  resume(): void;
  /** Starts again from zero, keeping the current paused/running state. */
  reset(): void;
  elapsedMs(): number;
}

export function createStopwatch(now: () => number = Date.now): Stopwatch {
  let accumulated = 0;
  let runningSince: number | null = now();

  return {
    pause() {
      if (runningSince !== null) {
        accumulated += Math.max(0, now() - runningSince);
        runningSince = null;
      }
    },
    resume() {
      if (runningSince === null) {
        runningSince = now();
      }
    },
    reset() {
      accumulated = 0;
      if (runningSince !== null) {
        runningSince = now();
      }
    },
    elapsedMs() {
      return accumulated + (runningSince === null ? 0 : Math.max(0, now() - runningSince));
    },
  };
}

/** One stopwatch per mounted level, paused while the app is not active or `paused` is true. */
export function useSolveStopwatch(paused: boolean): Stopwatch {
  const stopwatchRef = useRef<Stopwatch | null>(null);
  if (stopwatchRef.current === null) {
    stopwatchRef.current = createStopwatch();
  }
  const stopwatch = stopwatchRef.current;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  const sync = useCallback(
    (appState: unknown) => {
      // Only a known "away" state pauses; an unknown state keeps counting.
      if (pausedRef.current || appState === 'background' || appState === 'inactive') {
        stopwatch.pause();
      } else {
        stopwatch.resume();
      }
    },
    [stopwatch],
  );

  useEffect(() => {
    sync(AppState.currentState);
  }, [paused, sync]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', sync);
    return () => subscription.remove();
  }, [sync]);

  return stopwatch;
}
