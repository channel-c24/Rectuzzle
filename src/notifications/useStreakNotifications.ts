import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import type { TranslationFunction } from '../i18n/translate';
import type { KeyValueStorage } from '../storage/keyValue';
import type { DailyStreakStore } from '../storage/dailyStreak';
import {
  createNotificationCenter,
  type NotificationCenter,
  type NotificationCenterState,
} from './notificationCenter';
import { notificationsSdk } from './notificationsSdk';

const centers = new WeakMap<KeyValueStorage, NotificationCenter>();

/** One shared reminder center per storage. */
export function notificationCenterFor(storage: KeyValueStorage): NotificationCenter {
  let center = centers.get(storage);
  if (center === undefined) {
    center = createNotificationCenter(storage, notificationsSdk);
    centers.set(storage, center);
  }
  return center;
}

export function useNotificationCenter(center: NotificationCenter): NotificationCenterState {
  useEffect(() => {
    void center.load();
  }, [center]);
  return useSyncExternalStore(center.subscribe, center.get, center.get);
}

/**
 * Keeps the scheduled streak reminders in step with the game: plans again
 * whenever the streak, the language or the next level changes, and every time
 * the app goes to the background. Coming back re-reads the phone permission,
 * which the player may have changed in the phone settings.
 */
export function useStreakNotificationSync(
  center: NotificationCenter,
  streak: DailyStreakStore,
  nextLevel: number | null,
  t: TranslationFunction,
): void {
  useEffect(() => {
    let active = true;
    const plan = () => {
      if (active && streak.isLoaded()) {
        void center.reschedule({ streak: streak.get(), nextLevel, t });
      }
    };
    void streak.load().then(plan, () => {});
    const unsubscribeStreak = streak.subscribe(plan);
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'background') {
        plan();
      } else if (next === 'active') {
        void center.refreshPermission();
      }
    });
    return () => {
      active = false;
      unsubscribeStreak();
      subscription.remove();
    };
  }, [center, streak, nextLevel, t]);
}
