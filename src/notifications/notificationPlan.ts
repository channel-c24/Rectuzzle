/**
 * Which local reminders to schedule, worked out from the daily streak alone.
 * Everything here is pure; the phone's scheduler lives in notificationsSdk.ts.
 *
 * The app cannot run in the background, so each time it closes it plans the
 * coming days as if the player will not open it again, and replaces whatever
 * was scheduled before. Opening the app and playing simply plans again.
 *
 * Rules:
 * - At most one notification a day, never between 22:00 and 09:00.
 * - Streak at risk: 20:00 on a day the streak is alive but the goal is not met.
 * - Rescue: 10:00 on the day after exactly one missed day, when the ▶ rescue
 *   is available (once a week).
 * - Come back: 19:00 three days after the app was last used, then once more a
 *   week later, then nothing.
 * - Milestone: 20:00 on the day a 7/30/100/365-day streak is reached (it is
 *   not shown if the game is open at that moment).
 */
import {
  addDays,
  canRescueStreak,
  dailyGoalFor,
  dayKeyFor,
  type DailyStreakState,
  type DayKey,
} from '../state/dailyStreak';

export type NotificationKind = 'streakAtRisk' | 'streakRescue' | 'comeBack' | 'milestone';

export interface PlannedNotification {
  readonly kind: NotificationKind;
  readonly at: Date;
  /** Streak days the message talks about (all kinds but comeBack). */
  readonly streak: number;
  /** Stars still missing for the day's goal (streakAtRisk only). */
  readonly starsLeft: number;
  /** Next unsolved Classic level number, or null when all are solved. */
  readonly level: number | null;
}

export const STREAK_AT_RISK_HOUR = 20;
export const STREAK_RESCUE_HOUR = 10;
export const COME_BACK_HOUR = 19;
export const MILESTONE_HOUR = 20;
export const QUIET_START_HOUR = 22;
export const QUIET_END_HOUR = 9;

/** Days without the app before the first come-back reminder, then the gap. */
export const COME_BACK_AFTER_DAYS = 3;
export const COME_BACK_REPEAT_DAYS = 7;

export const STREAK_MILESTONES: readonly number[] = [7, 30, 100, 365];

/** Higher wins when two notifications fall on the same day. */
const PRIORITY: Record<NotificationKind, number> = {
  streakRescue: 4,
  streakAtRisk: 3,
  milestone: 2,
  comeBack: 1,
};

export interface NotificationPlanInput {
  readonly now: Date;
  readonly streak: DailyStreakState;
  /** 1-based number of the first unsolved Classic level, or null. */
  readonly nextLevel: number | null;
}

/** A moment on a local calendar day at a whole hour. */
export function atLocalHour(day: DayKey, hour: number): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y!, m! - 1, d!, hour, 0, 0, 0);
}

export function isQuietHour(date: Date): boolean {
  const hour = date.getHours();
  return hour >= QUIET_START_HOUR || hour < QUIET_END_HOUR;
}

export function planNotifications({
  now,
  streak,
  nextLevel,
}: NotificationPlanInput): PlannedNotification[] {
  const today = dayKeyFor(now);
  const tomorrow = addDays(today, 1);
  const candidates: PlannedNotification[] = [];
  const add = (
    kind: NotificationKind,
    day: DayKey,
    hour: number,
    values: { streak?: number; starsLeft?: number } = {},
  ) => {
    candidates.push({
      kind,
      at: atLocalHour(day, hour),
      streak: values.streak ?? 0,
      starsLeft: values.starsLeft ?? 0,
      level: nextLevel,
    });
  };

  const { lastGoalDay, currentStreak } = streak;
  if (lastGoalDay !== null && currentStreak > 0) {
    if (lastGoalDay === addDays(today, -1)) {
      // Alive today, goal not met yet.
      const todayStars = streak.dayKey === today ? streak.todayStars : 0;
      const starsLeft = Math.max(1, dailyGoalFor(streak, today) - todayStars);
      add('streakAtRisk', today, STREAK_AT_RISK_HOUR, { streak: currentStreak, starsLeft });
    } else if (lastGoalDay === today) {
      if (STREAK_MILESTONES.includes(currentStreak)) {
        add('milestone', today, MILESTONE_HOUR, { streak: currentStreak });
      }
      // If the app stays closed tomorrow, the streak is at risk then.
      add('streakAtRisk', tomorrow, STREAK_AT_RISK_HOUR, {
        streak: currentStreak,
        starsLeft: dailyGoalFor(streak, tomorrow),
      });
    }

    const rescueDay = addDays(lastGoalDay, 2);
    if (rescueDay >= today && canRescueStreak(streak, rescueDay)) {
      add('streakRescue', rescueDay, STREAK_RESCUE_HOUR, { streak: currentStreak });
    }
  }

  const firstComeBack = addDays(today, COME_BACK_AFTER_DAYS);
  add('comeBack', firstComeBack, COME_BACK_HOUR);
  add('comeBack', addDays(firstComeBack, COME_BACK_REPEAT_DAYS), COME_BACK_HOUR);

  const byDay = new Map<DayKey, PlannedNotification>();
  for (const candidate of candidates) {
    if (candidate.at.getTime() <= now.getTime() || isQuietHour(candidate.at)) {
      continue;
    }
    const day = dayKeyFor(candidate.at);
    const kept = byDay.get(day);
    if (kept === undefined || PRIORITY[candidate.kind] > PRIORITY[kept.kind]) {
      byDay.set(day, candidate);
    }
  }
  return [...byDay.values()].sort((a, b) => a.at.getTime() - b.at.getTime());
}

/** 1-based number of the first unsolved level, or null when all are solved. */
export function nextUnsolvedLevel(
  completedIndices: readonly number[],
  totalLevels: number,
): number | null {
  const done = new Set(completedIndices);
  for (let index = 0; index < totalLevels; index += 1) {
    if (!done.has(index)) {
      return index + 1;
    }
  }
  return null;
}
