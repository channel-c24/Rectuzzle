import {
  INITIAL_DAILY_STREAK,
  addDailyStars,
  canRescueStreak,
  dayKeyFor,
  isDayKey,
  rescueStreak,
  type DailyStreakState,
} from '../state/dailyStreak';
import type { KeyValueStorage } from './keyValue';
import { createSerialTaskQueue } from './serialTaskQueue';

export const DAILY_STREAK_KEY = 'rectpuzzle.dailyStreak.v1';
const DAILY_STREAK_VERSION = 1;

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function dayOrNull(value: unknown): string | null {
  return isDayKey(value) ? value : null;
}

/** Unreadable data counts as "no streak yet": it must never block play. */
export function parseDailyStreak(raw: string | null): DailyStreakState {
  if (raw === null) {
    return INITIAL_DAILY_STREAK;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return INITIAL_DAILY_STREAK;
    }
    const r = parsed as Record<string, unknown>;
    if (r.version !== DAILY_STREAK_VERSION) {
      return INITIAL_DAILY_STREAK;
    }
    const currentStreak = isCount(r.currentStreak) ? r.currentStreak : 0;
    const dayKey = dayOrNull(r.dayKey);
    const todayStars = isCount(r.todayStars) ? r.todayStars : 0;
    return {
      dayKey,
      todayStars,
      currentStreak,
      longestStreak: Math.max(currentStreak, isCount(r.longestStreak) ? r.longestStreak : 0),
      lastGoalDay: dayOrNull(r.lastGoalDay),
      lastRescueDay: dayOrNull(r.lastRescueDay),
      // Added in 1.1: records saved before have no day record yet.
      bestDayStars: Math.max(todayStars, isCount(r.bestDayStars) ? r.bestDayStars : 0),
      bestDayKey: dayOrNull(r.bestDayKey) ?? (todayStars > 0 ? dayKey : null),
      previousBestDayStars: isCount(r.previousBestDayStars) ? r.previousBestDayStars : 0,
    };
  } catch {
    return INITIAL_DAILY_STREAK;
  }
}

export function serializeDailyStreak(state: DailyStreakState): string {
  return JSON.stringify({ version: DAILY_STREAK_VERSION, ...state });
}

/**
 * The player's daily star streak, shared by every screen. Loads once from
 * storage and writes each change back in order. Changes made before the saved
 * record arrives are applied on top of it.
 */
export interface DailyStreakStore {
  get(): DailyStreakState;
  isLoaded(): boolean;
  load(): Promise<DailyStreakState>;
  /** Adds Classic stars to today. Resolves true when they completed today's goal. */
  addStars(stars: number): Promise<boolean>;
  canRescue(): boolean;
  /** Keeps the streak after one missed day. Returns false when not possible. */
  rescue(): boolean;
  /** Forgets the streak (progress reset). */
  clear(): Promise<void>;
  subscribe(listener: () => void): () => void;
}

export function createDailyStreakStore(
  storage: KeyValueStorage,
  now: () => Date = () => new Date(),
): DailyStreakStore {
  const queue = createSerialTaskQueue();
  const listeners = new Set<() => void>();
  let state: DailyStreakState = INITIAL_DAILY_STREAK;
  let loaded = false;
  let loading: Promise<DailyStreakState> | null = null;

  const notify = () => listeners.forEach((listener) => listener());
  const persist = () => {
    const snapshot = state;
    void queue
      .run(() => storage.setItem(DAILY_STREAK_KEY, serializeDailyStreak(snapshot)))
      .catch(() => undefined);
  };
  const today = () => dayKeyFor(now());

  const store: DailyStreakStore = {
    get: () => state,
    isLoaded: () => loaded,
    load() {
      if (loading === null) {
        loading = queue
          .run(() => storage.getItem(DAILY_STREAK_KEY))
          .then(parseDailyStreak, () => INITIAL_DAILY_STREAK)
          .then((saved) => {
            state = saved;
            loaded = true;
            notify();
            return state;
          });
      }
      return loading;
    },
    async addStars(stars) {
      await store.load();
      const result = addDailyStars(state, stars, today());
      if (result.state !== state) {
        state = result.state;
        persist();
        notify();
      }
      return result.goalReached;
    },
    canRescue: () => loaded && canRescueStreak(state, today()),
    rescue() {
      if (!store.canRescue()) {
        return false;
      }
      state = rescueStreak(state, today());
      persist();
      notify();
      return true;
    },
    async clear() {
      await store.load();
      await queue.run(() => storage.removeItem(DAILY_STREAK_KEY));
      state = INITIAL_DAILY_STREAK;
      notify();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  return store;
}
