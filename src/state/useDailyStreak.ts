import { useEffect, useMemo, useSyncExternalStore } from 'react';

import type { KeyValueStorage } from '../storage/keyValue';
import { createDailyStreakStore, type DailyStreakStore } from '../storage/dailyStreak';
import { dayKeyFor, viewDailyStreak, type DailyStreakState, type DailyStreakView } from './dailyStreak';

const stores = new WeakMap<KeyValueStorage, DailyStreakStore>();

/** One shared streak store per storage, so every screen sees the same day. */
export function dailyStreakFor(storage: KeyValueStorage): DailyStreakStore {
  let store = stores.get(storage);
  if (store === undefined) {
    store = createDailyStreakStore(storage);
    stores.set(storage, store);
  }
  return store;
}

const NO_STATE = () => null;
const NO_SUBSCRIPTION = () => () => {};

/**
 * Today's streak numbers, or `null` until the saved record is read (or when
 * there is no store). Loads the saved record on first use.
 */
export function useDailyStreak(store: DailyStreakStore | null): DailyStreakView | null {
  useEffect(() => {
    if (store !== null && !store.isLoaded()) {
      void store.load();
    }
  }, [store]);
  const snapshot: () => DailyStreakState | null =
    store === null ? NO_STATE : () => (store.isLoaded() ? store.get() : null);
  const state = useSyncExternalStore(store?.subscribe ?? NO_SUBSCRIPTION, snapshot, snapshot);
  const day = dayKeyFor(new Date());
  return useMemo(() => (state === null ? null : viewDailyStreak(state, day)), [state, day]);
}
