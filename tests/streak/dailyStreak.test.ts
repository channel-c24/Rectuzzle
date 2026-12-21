import {
  DAILY_STAR_GOAL,
  INITIAL_DAILY_STREAK,
  addDailyStars,
  addDays,
  canRescueStreak,
  dayKeyFor,
  newStarsForSolve,
  rescueStreak,
  viewDailyStreak,
  type DailyStreakState,
} from '../../src/state/dailyStreak';
import {
  DAILY_STREAK_KEY,
  createDailyStreakStore,
  parseDailyStreak,
  serializeDailyStreak,
} from '../../src/storage/dailyStreak';
import type { KeyValueStorage } from '../../src/storage/keyValue';

function memoryStorage(initial: Record<string, string> = {}): KeyValueStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: async (key) => data[key] ?? null,
    setItem: async (key, value) => {
      data[key] = value;
    },
    removeItem: async (key) => {
      delete data[key];
    },
  };
}

function reachGoal(state: DailyStreakState, day: string): DailyStreakState {
  return addDailyStars(state, DAILY_STAR_GOAL, day).state;
}

describe('day keys', () => {
  it('uses the local calendar day and handles month and year ends', () => {
    expect(dayKeyFor(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
  });
});

describe('newStarsForSolve', () => {
  it('counts only stars the level did not have yet', () => {
    expect(newStarsForSolve(undefined, 3)).toBe(3);
    expect(newStarsForSolve(1, 3)).toBe(2);
    expect(newStarsForSolve(3, 2)).toBe(0);
    expect(newStarsForSolve(undefined, 1)).toBe(1); // skipped level
    expect(newStarsForSolve(2, 1)).toBe(0);
    expect(newStarsForSolve(undefined, null)).toBe(0);
  });
});

describe('addDailyStars', () => {
  it('reaches the goal once a day and grows the streak on consecutive days', () => {
    let result = addDailyStars(INITIAL_DAILY_STREAK, 6, '2026-12-19');
    expect(result.goalReached).toBe(false);
    result = addDailyStars(result.state, 4, '2026-12-19');
    expect(result.goalReached).toBe(true);
    expect(result.state.currentStreak).toBe(1);
    result = addDailyStars(result.state, 3, '2026-12-19');
    expect(result.goalReached).toBe(false);
    expect(result.state.todayStars).toBe(13);

    const next = reachGoal(result.state, '2026-12-20');
    expect(next.currentStreak).toBe(2);
    expect(next.longestStreak).toBe(2);
  });

  it('starts over after a missed day and keeps the longest streak', () => {
    let state = reachGoal(INITIAL_DAILY_STREAK, '2026-12-01');
    state = reachGoal(state, '2026-12-02');
    state = reachGoal(state, '2026-12-05');
    expect(state.currentStreak).toBe(1);
    expect(state.longestStreak).toBe(2);
  });

  it('starts each day from zero stars', () => {
    const state = addDailyStars(INITIAL_DAILY_STREAK, 7, '2026-12-01').state;
    expect(viewDailyStreak(state, '2026-12-02').todayStars).toBe(0);
    expect(addDailyStars(state, 2, '2026-12-02').state.todayStars).toBe(2);
  });
});

describe('view', () => {
  it('shows the streak until a full day is missed', () => {
    const state = reachGoal(reachGoal(INITIAL_DAILY_STREAK, '2026-12-01'), '2026-12-02');
    expect(viewDailyStreak(state, '2026-12-02')).toMatchObject({ streak: 2, goalMetToday: true });
    expect(viewDailyStreak(state, '2026-12-03')).toMatchObject({ streak: 2, goalMetToday: false, canRescue: false });
    expect(viewDailyStreak(state, '2026-12-04')).toMatchObject({ streak: 0, canRescue: true, rescuableStreak: 2 });
    expect(viewDailyStreak(state, '2026-12-05')).toMatchObject({ streak: 0, canRescue: false });
  });
});

describe('rescue', () => {
  it('keeps the streak after one missed day, then the next goal adds to it', () => {
    let state = reachGoal(reachGoal(INITIAL_DAILY_STREAK, '2026-12-01'), '2026-12-02');
    state = rescueStreak(state, '2026-12-04');
    expect(viewDailyStreak(state, '2026-12-04')).toMatchObject({ streak: 2, canRescue: false });
    state = reachGoal(state, '2026-12-04');
    expect(state.currentStreak).toBe(3);
  });

  it('is offered at most once a week', () => {
    let state = reachGoal(INITIAL_DAILY_STREAK, '2026-12-01');
    state = rescueStreak(state, '2026-12-03');
    state = reachGoal(state, '2026-12-03');
    // Missed 12-04 → offered on 12-05, but the last rescue was 2 days ago.
    expect(canRescueStreak(state, '2026-12-05')).toBe(false);
    expect(rescueStreak(state, '2026-12-05')).toBe(state);
  });

  it('is not offered without a streak', () => {
    expect(canRescueStreak(INITIAL_DAILY_STREAK, '2026-12-05')).toBe(false);
  });
});

describe('storage', () => {
  it('round-trips and ignores bad data', () => {
    const state = reachGoal(INITIAL_DAILY_STREAK, '2026-12-01');
    expect(parseDailyStreak(serializeDailyStreak(state))).toEqual(state);
    expect(parseDailyStreak('nope')).toEqual(INITIAL_DAILY_STREAK);
    expect(parseDailyStreak(JSON.stringify({ version: 9 }))).toEqual(INITIAL_DAILY_STREAK);
  });

  it('store adds stars, saves them, rescues and clears', async () => {
    const storage = memoryStorage();
    let now = new Date(2026, 11, 1, 10);
    const store = createDailyStreakStore(storage, () => now);
    expect(await store.addStars(10)).toBe(true);
    await store.load();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(parseDailyStreak(storage.data[DAILY_STREAK_KEY] ?? null).currentStreak).toBe(1);

    now = new Date(2026, 11, 3, 9);
    expect(store.canRescue()).toBe(true);
    expect(store.rescue()).toBe(true);
    expect(store.rescue()).toBe(false);

    const reopened = createDailyStreakStore(storage, () => now);
    await new Promise((resolve) => setTimeout(resolve, 0));
    await reopened.load();
    expect(reopened.get().lastGoalDay).toBe('2026-12-02');

    await store.clear();
    expect(storage.data[DAILY_STREAK_KEY]).toBeUndefined();
    expect(store.get()).toEqual(INITIAL_DAILY_STREAK);
  });
});

describe('growing goal', () => {
  it('asks 10, then 15 from day 4, then 20 from day 8, and drops back after a break', () => {
    let state = INITIAL_DAILY_STREAK;
    const goals: number[] = [];
    for (let day = 1; day <= 9; day += 1) {
      const key = `2026-12-${String(day).padStart(2, '0')}`;
      goals.push(viewDailyStreak(state, key).goal);
      const almost = addDailyStars(state, viewDailyStreak(state, key).goal - 1, key);
      expect(almost.goalReached).toBe(false);
      const done = addDailyStars(almost.state, 1, key);
      expect(done.goalReached).toBe(true);
      expect(viewDailyStreak(done.state, key).goal).toBe(goals[goals.length - 1]);
      state = done.state;
    }
    expect(goals).toEqual([10, 10, 10, 15, 15, 15, 15, 20, 20]);
    expect(viewDailyStreak(state, '2026-12-12').goal).toBe(10);
  });
});

describe('one-day star record', () => {
  it('counts the most stars collected in one day', () => {
    let state = addDailyStars(INITIAL_DAILY_STREAK, 12, '2026-12-01').state;
    expect(state.bestDayStars).toBe(12);
    // The first day is a record, but not a "new" one: nothing was beaten.
    expect(viewDailyStreak(state, '2026-12-01').newRecordToday).toBe(false);

    state = addDailyStars(state, 5, '2026-12-02').state;
    expect(state.bestDayStars).toBe(12);
    expect(viewDailyStreak(state, '2026-12-02').newRecordToday).toBe(false);

    state = addDailyStars(state, 9, '2026-12-02').state;
    expect(state.bestDayStars).toBe(14);
    expect(state.previousBestDayStars).toBe(12);
    expect(viewDailyStreak(state, '2026-12-02').newRecordToday).toBe(true);

    // Beating its own record later the same day still compares with 12.
    state = addDailyStars(state, 3, '2026-12-02').state;
    expect(state.bestDayStars).toBe(17);
    expect(state.previousBestDayStars).toBe(12);

    // The next day the record stays, but it is no longer new.
    expect(viewDailyStreak(state, '2026-12-03')).toMatchObject({ bestDayStars: 17, newRecordToday: false });
  });

  it('starts the record from saves made before it existed', () => {
    const old = JSON.stringify({
      version: 1,
      dayKey: '2026-12-19',
      todayStars: 11,
      currentStreak: 1,
      longestStreak: 1,
      lastGoalDay: '2026-12-19',
      lastRescueDay: null,
    });
    expect(parseDailyStreak(old)).toMatchObject({
      bestDayStars: 11,
      bestDayKey: '2026-12-19',
      previousBestDayStars: 0,
    });
  });
});

