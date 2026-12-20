/**
 * The data the iOS Home Screen and Lock Screen widgets show. The app writes a
 * snapshot whenever the streak, progress, language or theme changes; the
 * widget only reads it. Everything here is pure, so it is easy to test.
 *
 * The widget keeps running while the app is closed, so the snapshot carries
 * the streak numbers for today AND tomorrow (the day changes at midnight with
 * no app around to recompute them). Any later day falls back to `idleDay`.
 */
import type { Puzzle, PuzzleCatalog } from '../domain/types';
import {
  DAILY_STAR_GOAL,
  addDays,
  dayKeyFor,
  viewDailyStreak,
  type DailyStreakState,
  type DayKey,
} from '../state/dailyStreak';
import type { ProgressState } from '../state/progress';
import type { ThemePreference } from '../ui/themeTypes';

export const WIDGET_SNAPSHOT_VERSION = 1;

/** From this local hour on, an unfinished goal with a live streak turns the widget orange. */
export const WIDGET_RISK_HOUR = 18;

export interface WidgetDay {
  readonly day: DayKey;
  readonly streak: number;
  readonly todayStars: number;
  readonly goal: number;
  readonly goalMet: boolean;
  /** Most stars ever collected in one day. */
  readonly bestDayStars: number;
  /** Today beat an earlier day's record. */
  readonly newRecord: boolean;
}

export interface WidgetLevel {
  /** 1-based level number, as shown in the app. */
  readonly number: number;
  readonly width: number;
  readonly height: number;
  /** Clues as [row, col, value], enough to draw a small preview. */
  readonly clues: readonly (readonly [number, number, number])[];
}

export interface WidgetLabels {
  /** "Bugün" / "Today". */
  readonly today: string;
  readonly goalDone: string;
  readonly atRisk: string;
  readonly startStreak: string;
  readonly upNext: string;
  readonly allDone: string;
  /** Contains `{number}`. */
  readonly level: string;
  /** Contains `{count}`. */
  readonly days: string;
  /** "Rekor {count} ★". */
  readonly record: string;
  readonly newRecord: string;
}

export interface WidgetSnapshot {
  readonly version: number;
  /** "system" follows the phone's appearance, like the app's own setting. */
  readonly theme: 'dark' | 'light' | 'system';
  readonly riskHour: number;
  /** Today and tomorrow, as seen when the snapshot was written. */
  readonly days: readonly WidgetDay[];
  /** Any later day: the streak is gone and the goal is back to the start. */
  readonly idleDay: Omit<WidgetDay, 'day'>;
  readonly nextLevel: WidgetLevel | null;
  readonly labels: WidgetLabels;
}

function widgetDay(state: DailyStreakState, day: DayKey): WidgetDay {
  const view = viewDailyStreak(state, day);
  return {
    day,
    streak: view.streak,
    todayStars: view.todayStars,
    goal: view.goal,
    goalMet: view.goalMetToday,
    bestDayStars: view.bestDayStars,
    newRecord: view.newRecordToday,
  };
}

/**
 * The Classic level the player would play next: the first unlocked level not
 * solved yet. `null` once every level is solved.
 */
export function nextClassicLevelIndex(
  progress: Pick<ProgressState, 'unlockedCount' | 'completedIndices'>,
  levelCount: number,
): number | null {
  const completed = new Set(progress.completedIndices);
  const unlocked = Math.min(levelCount, Math.max(1, progress.unlockedCount));
  for (let index = 0; index < unlocked; index += 1) {
    if (!completed.has(index)) {
      return index;
    }
  }
  return null;
}

function widgetLevel(puzzle: Puzzle, index: number): WidgetLevel {
  return {
    number: index + 1,
    width: puzzle.width,
    height: puzzle.height,
    clues: puzzle.clues.map((clue) => [clue.row, clue.col, clue.value] as const),
  };
}

export interface WidgetSnapshotInput {
  readonly streak: DailyStreakState;
  readonly progress: Pick<ProgressState, 'unlockedCount' | 'completedIndices'>;
  readonly puzzles: PuzzleCatalog;
  readonly theme: ThemePreference | null;
  readonly labels: WidgetLabels;
  readonly now: Date;
}

export function buildWidgetSnapshot(input: WidgetSnapshotInput): WidgetSnapshot {
  const today = dayKeyFor(input.now);
  const nextIndex = nextClassicLevelIndex(input.progress, input.puzzles.length);
  const nextPuzzle = nextIndex === null ? undefined : input.puzzles[nextIndex];
  return {
    version: WIDGET_SNAPSHOT_VERSION,
    theme: input.theme ?? 'system',
    riskHour: WIDGET_RISK_HOUR,
    days: [widgetDay(input.streak, today), widgetDay(input.streak, addDays(today, 1))],
    idleDay: {
      streak: 0,
      todayStars: 0,
      goal: DAILY_STAR_GOAL,
      goalMet: false,
      bestDayStars: input.streak.bestDayStars,
      newRecord: false,
    },
    nextLevel:
      nextIndex === null || nextPuzzle === undefined ? null : widgetLevel(nextPuzzle, nextIndex),
    labels: input.labels,
  };
}

/**
 * The level a widget link opens, from `rectuzzle://level/128`. `null` for
 * any other link.
 */
export function levelNumberFromWidgetUrl(url: string | null | undefined): number | null {
  if (typeof url !== 'string') {
    return null;
  }
  const match = /^rectuzzle:\/\/+level\/(\d{1,5})\/?(?:[?#].*)?$/iu.exec(url.trim());
  if (match === null) {
    return null;
  }
  const number = Number(match[1]);
  return Number.isInteger(number) && number >= 1 ? number : null;
}
