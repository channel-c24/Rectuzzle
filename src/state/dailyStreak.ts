/**
 * Daily star streak: collect DAILY_STAR_GOAL Classic stars in a day to keep a
 * run of days going. Days follow the phone's local calendar and change at
 * midnight. Everything here is pure; storage lives in storage/dailyStreak.ts.
 */

/** Stars to collect on the first days of a streak. */
export const DAILY_STAR_GOAL = 10;

/**
 * The daily goal grows with the streak: days 1-3 need 10 stars, days 4-7 need
 * 15, and from day 8 on 20. A broken streak starts again at 10.
 */
export const DAILY_GOAL_STEPS: readonly { readonly fromDay: number; readonly stars: number }[] = [
  { fromDay: 8, stars: 20 },
  { fromDay: 4, stars: 15 },
  { fromDay: 1, stars: DAILY_STAR_GOAL },
];

/** Stars needed on a given day of a streak (1 = first day). */
export function dailyGoalForStreakDay(streakDay: number): number {
  for (const step of DAILY_GOAL_STEPS) {
    if (streakDay >= step.fromDay) {
      return step.stars;
    }
  }
  return DAILY_STAR_GOAL;
}

/** After a rescue, the next one is offered only this many days later. */
export const STREAK_RESCUE_COOLDOWN_DAYS = 7;

/** A local calendar day as "YYYY-MM-DD". */
export type DayKey = string;

export interface DailyStreakState {
  /** The day `todayStars` belongs to. */
  readonly dayKey: DayKey | null;
  readonly todayStars: number;
  /** Length of the streak that ended on `lastGoalDay`. */
  readonly currentStreak: number;
  readonly longestStreak: number;
  /** Last day the goal was reached (or kept by a rescue). */
  readonly lastGoalDay: DayKey | null;
  /** Day a rescue was last used. */
  readonly lastRescueDay: DayKey | null;
  /** Most stars collected in one day (counted from version 1.1 on). */
  readonly bestDayStars: number;
  /** The day `bestDayStars` was reached. */
  readonly bestDayKey: DayKey | null;
  /** The record from an earlier day that `bestDayKey` beat (0 = no earlier record). */
  readonly previousBestDayStars: number;
}

export const INITIAL_DAILY_STREAK: DailyStreakState = {
  dayKey: null,
  todayStars: 0,
  currentStreak: 0,
  longestStreak: 0,
  lastGoalDay: null,
  lastRescueDay: null,
  bestDayStars: 0,
  bestDayKey: null,
  previousBestDayStars: 0,
};

const DAY_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/u;

export function isDayKey(value: unknown): value is DayKey {
  return typeof value === 'string' && DAY_KEY_PATTERN.test(value) && !Number.isNaN(dayNumber(value));
}

/** The phone's local calendar day of a moment. */
export function dayKeyFor(date: Date): DayKey {
  const y = date.getFullYear().toString().padStart(4, '0');
  const m = (date.getMonth() + 1).toString().padStart(2, '0');
  const d = date.getDate().toString().padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Days since 1970-01-01 for a day key, ignoring time zones. */
function dayNumber(key: DayKey): number {
  const [y, m, d] = key.split('-').map(Number);
  return Math.round(Date.UTC(y!, m! - 1, d!) / 86_400_000);
}

export function addDays(key: DayKey, days: number): DayKey {
  const date = new Date((dayNumber(key) + days) * 86_400_000);
  const y = date.getUTCFullYear().toString().padStart(4, '0');
  const m = (date.getUTCMonth() + 1).toString().padStart(2, '0');
  const d = date.getUTCDate().toString().padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysBetween(from: DayKey, to: DayKey): number {
  return dayNumber(to) - dayNumber(from);
}

/**
 * Stars that count toward the daily goal for one finished level: only stars
 * the level did not already have. Replaying a level for more stars counts the
 * difference; a level skipped with an ad counts its one star the same way.
 */
export function newStarsForSolve(previousBest: number | undefined, stars: number | null): number {
  if (stars === null || !Number.isFinite(stars)) {
    return 0;
  }
  return Math.max(0, Math.floor(stars) - Math.max(0, previousBest ?? 0));
}

/** Which day of the streak `today` is, counting today as a goal day. */
function streakDayFor(state: DailyStreakState, today: DayKey): number {
  if (state.lastGoalDay === today) {
    return Math.max(1, state.currentStreak);
  }
  if (state.lastGoalDay !== null && state.lastGoalDay === addDays(today, -1)) {
    return state.currentStreak + 1;
  }
  return 1;
}

/** Stars needed today. */
export function dailyGoalFor(state: DailyStreakState, today: DayKey): number {
  return dailyGoalForStreakDay(streakDayFor(state, today));
}

function rollOver(state: DailyStreakState, today: DayKey): DailyStreakState {
  return state.dayKey === today ? state : { ...state, dayKey: today, todayStars: 0 };
}

/** Keeps the one-day record up to date with today's count. */
function withDayRecord(state: DailyStreakState, today: DayKey): DailyStreakState {
  if (state.todayStars <= state.bestDayStars) {
    return state;
  }
  return {
    ...state,
    bestDayStars: state.todayStars,
    bestDayKey: today,
    // Beating today's own record keeps the earlier day's record to compare with.
    previousBestDayStars:
      state.bestDayKey === today ? state.previousBestDayStars : state.bestDayStars,
  };
}

export interface AddStarsResult {
  readonly state: DailyStreakState;
  /** True when these stars completed today's goal. */
  readonly goalReached: boolean;
}

export function addDailyStars(
  state: DailyStreakState,
  stars: number,
  today: DayKey,
): AddStarsResult {
  const count = Math.floor(stars);
  if (!(count > 0)) {
    return { state, goalReached: false };
  }
  const current = rollOver(state, today);
  const todayStars = current.todayStars + count;
  const alreadyMet = current.lastGoalDay === today;
  if (alreadyMet || todayStars < dailyGoalFor(current, today)) {
    return { state: withDayRecord({ ...current, todayStars }, today), goalReached: false };
  }
  const continues = current.lastGoalDay !== null && current.lastGoalDay === addDays(today, -1);
  const currentStreak = continues ? current.currentStreak + 1 : 1;
  return {
    state: withDayRecord(
      {
        ...current,
        todayStars,
        currentStreak,
        longestStreak: Math.max(current.longestStreak, currentStreak),
        lastGoalDay: today,
      },
      today,
    ),
    goalReached: true,
  };
}

/**
 * A streak can be rescued on the day after exactly one missed day, once a
 * week. The rescue keeps the streak (it does not add the missed day).
 */
export function canRescueStreak(state: DailyStreakState, today: DayKey): boolean {
  if (state.currentStreak <= 0 || state.lastGoalDay === null) {
    return false;
  }
  if (state.lastGoalDay !== addDays(today, -2)) {
    return false;
  }
  return (
    state.lastRescueDay === null ||
    daysBetween(state.lastRescueDay, today) >= STREAK_RESCUE_COOLDOWN_DAYS
  );
}

export function rescueStreak(state: DailyStreakState, today: DayKey): DailyStreakState {
  if (!canRescueStreak(state, today)) {
    return state;
  }
  return { ...state, lastGoalDay: addDays(today, -1), lastRescueDay: today };
}

export interface DailyStreakView {
  readonly todayStars: number;
  readonly goal: number;
  readonly goalMetToday: boolean;
  /** The streak still alive today (0 once a day was missed). */
  readonly streak: number;
  readonly longestStreak: number;
  /** True when a missed day can be rescued now. */
  readonly canRescue: boolean;
  /** The streak a rescue would keep. */
  readonly rescuableStreak: number;
  /** Most stars collected in one day. */
  readonly bestDayStars: number;
  /** True when today beat the record of an earlier day. */
  readonly newRecordToday: boolean;
}

export function viewDailyStreak(state: DailyStreakState, today: DayKey): DailyStreakView {
  const alive =
    state.lastGoalDay !== null &&
    (state.lastGoalDay === today || state.lastGoalDay === addDays(today, -1));
  const canRescue = canRescueStreak(state, today);
  return {
    todayStars: state.dayKey === today ? state.todayStars : 0,
    goal: dailyGoalFor(state, today),
    goalMetToday: state.lastGoalDay === today,
    streak: alive ? state.currentStreak : 0,
    longestStreak: state.longestStreak,
    canRescue,
    rescuableStreak: canRescue ? state.currentStreak : 0,
    bestDayStars: state.bestDayStars,
    newRecordToday: state.bestDayKey === today && state.previousBestDayStars > 0,
  };
}
