import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import type { PuzzleCatalog } from '../domain/types';
import { useTranslation } from '../i18n';
import type { ProgressState } from '../state/progress';
import type { DailyStreakStore } from '../storage/dailyStreak';
import type { ThemePreference } from '../ui/themeTypes';
import { buildWidgetSnapshot, type WidgetLabels } from './widgetSnapshot';
import { widgetStorage, type WidgetStorage } from './widgetStorage';

interface WidgetSyncInput {
  readonly streakStore: DailyStreakStore;
  readonly progress: Pick<ProgressState, 'unlockedCount' | 'completedIndices'>;
  /** Progress is written only once it is read, so a widget never shows level 1 by mistake. */
  readonly progressReady: boolean;
  readonly puzzles: PuzzleCatalog;
  readonly theme: ThemePreference | null;
  readonly storage?: WidgetStorage;
}

/**
 * Keeps the iOS widgets up to date: writes a fresh snapshot whenever the
 * streak, progress, language or theme changes, and when the app comes back to
 * the foreground (the day may have changed). Identical snapshots are skipped.
 */
export function useWidgetSync({
  streakStore,
  progress,
  progressReady,
  puzzles,
  theme,
  storage = widgetStorage(),
}: WidgetSyncInput): void {
  const { t } = useTranslation();
  const streak = useSyncExternalStore(streakStore.subscribe, streakStore.get, streakStore.get);
  const streakLoaded = streakStore.isLoaded();
  const lastWritten = useRef<string | null>(null);
  const foregroundTick = useForegroundTick();

  const labels: WidgetLabels = useMemo(
    () => ({
      today: t('widget.today'),
      goalDone: t('widget.goalDone'),
      atRisk: t('widget.atRisk'),
      startStreak: t('widget.startStreak'),
      upNext: t('widget.upNext'),
      allDone: t('widget.allDone'),
      level: t('game.levelTitle', { number: '{number}' }),
      days: t('streak.days', { count: '{count}' }),
      record: t('widget.record', { count: '{count}' }),
      newRecord: t('widget.newRecord'),
    }),
    [t],
  );

  useEffect(() => {
    if (!streakLoaded || !progressReady) {
      return;
    }
    const snapshot = buildWidgetSnapshot({
      streak,
      progress,
      puzzles,
      theme,
      labels,
      now: new Date(),
    });
    const json = JSON.stringify(snapshot);
    if (json === lastWritten.current) {
      return;
    }
    lastWritten.current = json;
    try {
      storage.write(json);
    } catch {
      // A widget is a bonus: a failed write must never affect the game.
    }
  }, [foregroundTick, labels, progress, progressReady, puzzles, storage, streak, streakLoaded, theme]);

}

/** Counts returns to the foreground, so the snapshot is rebuilt for a new day. */
function useForegroundTick(): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') {
        setTick((count) => count + 1);
      }
    });
    return () => subscription.remove();
  }, []);
  return tick;
}
