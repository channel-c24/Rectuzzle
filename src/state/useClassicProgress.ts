import { useCallback, useEffect, useReducer, useRef, useState } from 'react';

import type { Puzzle } from '../domain/types';
import {
  serializeClassicProgress,
  type ClassicProgressLoad,
} from '../storage/classicProgress';
import {
  enqueueClassicProgressLoad,
  enqueueClassicProgressSave,
  enqueueInvalidClassicProgressBackup,
} from '../storage/classicProgressQueue';
import type { KeyValueStorage } from '../storage/keyValue';
import {
  createInitialProgress,
  progressFromRecord,
  progressReducer,
  progressToRecord,
  type ProgressState,
} from './progress';
import type { StarRating } from './starRating';

export type ClassicProgressLoadStatus = 'loading' | 'ready' | 'unavailable';

export interface ClassicProgressApi {
  readonly progress: ProgressState;
  readonly loadStatus: ClassicProgressLoadStatus;
  readonly completePuzzle: (puzzleId: string, stars?: StarRating | null) => void;
  /**
   * Persists the canonical initial progress record and only then resets the
   * in-memory state. Rejects when storage is unavailable or the write fails.
   */
  readonly resetProgress: () => Promise<void>;
}

/**
 * Owns Classic progress hydration and persistence.
 *
 * Writes are gated on a resolved, usable storage read. A rejected read keeps
 * progress session-only. An unusable record is backed up first; if that backup
 * fails, persistence stays disabled for the rest of the session.
 */
export interface ClassicProgressOptions {
  /** Test builds only: start with every level open. Saved progress merges in. */
  readonly unlockAll?: boolean;
}

export function useClassicProgress(
  levels: readonly Puzzle[],
  storage: KeyValueStorage,
  options: ClassicProgressOptions = {},
): ClassicProgressApi {
  const unlockAll = options.unlockAll === true;
  const [progress, dispatch] = useReducer(progressReducer, undefined, () => {
    const initial = createInitialProgress();
    return unlockAll ? { ...initial, unlockedCount: Math.max(1, levels.length) } : initial;
  });
  const [loadStatus, setLoadStatus] = useState<ClassicProgressLoadStatus>('loading');

  const levelsRef = useRef(levels);
  levelsRef.current = levels;

  const lastWrittenRef = useRef<string | null>(null);
  // Synchronous mirror of the latest dispatched progress. Save effects read it
  // so a render from before a reset can never enqueue an old snapshot after the
  // reset write has been queued.
  const progressRef = useRef<ProgressState>(progress);
  const resettingRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    async function hydrate(): Promise<void> {
      let result: ClassicProgressLoad;
      try {
        result = await enqueueClassicProgressLoad(storage).promise;
      } catch {
        if (!cancelled) {
          setLoadStatus('unavailable');
        }
        return;
      }

      if (cancelled) {
        return;
      }

      switch (result.status) {
        case 'missing':
          setLoadStatus('ready');
          return;

        case 'loaded': {
          const snapshot = progressFromRecord(result.record, levelsRef.current);
          // Seed with the normalized loaded runtime so an unchanged session
          // does not write the same progress back at startup. Progress made
          // while loading is merged in, mirroring the reducer's hydrate.
          lastWrittenRef.current = serializeClassicProgress(
            progressToRecord(snapshot, levelsRef.current),
          );
          progressRef.current = progressReducer(progressRef.current, {
            type: 'hydrate',
            snapshot,
          });
          dispatch({ type: 'hydrate', snapshot });
          setLoadStatus('ready');
          return;
        }

        case 'invalid': {
          try {
            await enqueueInvalidClassicProgressBackup(storage, result.raw).promise;
          } catch {
            if (!cancelled) {
              setLoadStatus('unavailable');
            }
            return;
          }

          if (cancelled) {
            return;
          }

          // Progress made while the read/backup was in flight is kept and
          // persisted once writes are enabled.
          lastWrittenRef.current = null;
          setLoadStatus('ready');
          return;
        }

        case 'error':
          setLoadStatus('unavailable');
          return;
      }
    }

    void hydrate();

    return () => {
      cancelled = true;
    };
  }, [levels, storage]);

  useEffect(() => {
    if (loadStatus !== 'ready' || resettingRef.current) {
      return;
    }

    const record = progressToRecord(progress, levels);
    const serialized = serializeClassicProgress(record);
    if (serialized === lastWrittenRef.current) {
      return;
    }

    // A newer dispatch (for example a reset) may already be authoritative even
    // though this effect belongs to an older render. Never persist the stale
    // snapshot over it.
    if (
      serializeClassicProgress(progressToRecord(progressRef.current, levels)) !==
      serialized
    ) {
      return;
    }

    lastWrittenRef.current = serialized;
    enqueueClassicProgressSave(storage, record).promise.catch(() => {
      if (lastWrittenRef.current === serialized) {
        lastWrittenRef.current = null;
      }
    });
  }, [levels, loadStatus, progress, storage]);

  const completePuzzle = useCallback((puzzleId: string, stars?: StarRating | null) => {
    const catalog = levelsRef.current;
    const index = catalog.findIndex((puzzle) => puzzle.id === puzzleId);
    if (index < 0) {
      return;
    }
    const action = {
      type: 'completeLevel' as const,
      index,
      totalLevels: catalog.length,
      puzzleId,
      stars: stars ?? null,
    };
    progressRef.current = progressReducer(progressRef.current, action);
    dispatch(action);
  }, []);

  const resetProgress = useCallback(async () => {
    if (loadStatus !== 'ready') {
      throw new Error('Classic progress is not ready to reset.');
    }

    const initial = createInitialProgress();
    const record = progressToRecord(initial, levelsRef.current);
    const serialized = serializeClassicProgress(record);

    // Block older render effects for the whole write window. They resume only
    // after the reset has either committed or failed.
    resettingRef.current = true;
    try {
      await enqueueClassicProgressSave(storage, record).promise;
    } catch (error) {
      resettingRef.current = false;
      throw error;
    }
    resettingRef.current = false;

    lastWrittenRef.current = serialized;
    progressRef.current = initial;
    dispatch({ type: 'reset' });
  }, [loadStatus, storage]);

  return { progress, loadStatus, completePuzzle, resetProgress };
}
