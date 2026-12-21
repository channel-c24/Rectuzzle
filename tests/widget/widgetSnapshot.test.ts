import { PUZZLES } from '../../src/data';
import { INITIAL_DAILY_STREAK, type DailyStreakState } from '../../src/state/dailyStreak';
import {
  WIDGET_RISK_HOUR,
  buildWidgetSnapshot,
  levelNumberFromWidgetUrl,
  nextClassicLevelIndex,
  type WidgetLabels,
} from '../../src/widget/widgetSnapshot';

const labels: WidgetLabels = {
  today: 'Bugün',
  goalDone: 'Hedef tamam',
  atRisk: 'Seri tehlikede!',
  startStreak: 'Seriye başla',
  upNext: 'Sıradaki',
  allDone: 'Tüm bölümler bitti',
  level: 'Bölüm {number}',
  days: '{count} gün',
  record: 'Rekor {count} ★',
  newRecord: 'Yeni rekor!',
};

const NOW = new Date(2026, 11, 20, 14, 30);

function streak(partial: Partial<DailyStreakState>): DailyStreakState {
  return { ...INITIAL_DAILY_STREAK, ...partial };
}

function build(state: DailyStreakState, progress = { unlockedCount: 1, completedIndices: [] as number[] }) {
  return buildWidgetSnapshot({ streak: state, progress, puzzles: PUZZLES, theme: 'dark', labels, now: NOW });
}

describe('nextClassicLevelIndex', () => {
  it('is the first unlocked level not solved yet', () => {
    expect(nextClassicLevelIndex({ unlockedCount: 1, completedIndices: [] }, 10)).toBe(0);
    expect(nextClassicLevelIndex({ unlockedCount: 5, completedIndices: [0, 1, 3] }, 10)).toBe(2);
    expect(nextClassicLevelIndex({ unlockedCount: 5, completedIndices: [0, 1, 2, 3] }, 10)).toBe(4);
  });

  it('is null once every level is solved', () => {
    expect(nextClassicLevelIndex({ unlockedCount: 3, completedIndices: [0, 1, 2] }, 3)).toBeNull();
  });
});

describe('buildWidgetSnapshot', () => {
  it('carries today and tomorrow while the streak is alive', () => {
    const snapshot = build(
      streak({ dayKey: '2026-12-20', todayStars: 6, currentStreak: 5, longestStreak: 5, lastGoalDay: '2026-12-19' }),
    );
    expect(snapshot.days).toEqual([
      { day: '2026-12-20', streak: 5, todayStars: 6, goal: 15, goalMet: false, bestDayStars: 0, newRecord: false },
      // Tomorrow, if today's goal is missed, the streak is gone.
      { day: '2026-12-21', streak: 0, todayStars: 0, goal: 10, goalMet: false, bestDayStars: 0, newRecord: false },
    ]);
    expect(snapshot.idleDay).toEqual({
      streak: 0,
      todayStars: 0,
      goal: 10,
      goalMet: false,
      bestDayStars: 0,
      newRecord: false,
    });
    expect(snapshot.riskHour).toBe(WIDGET_RISK_HOUR);
    expect(snapshot.theme).toBe('dark');
  });

  it('keeps the streak for tomorrow once today is done', () => {
    const snapshot = build(
      streak({
        dayKey: '2026-12-20',
        todayStars: 25,
        currentStreak: 6,
        longestStreak: 6,
        lastGoalDay: '2026-12-20',
        bestDayStars: 25,
        bestDayKey: '2026-12-20',
        previousBestDayStars: 18,
      }),
    );
    expect(snapshot.days[0]).toEqual({
      day: '2026-12-20', streak: 6, todayStars: 25, goal: 15, goalMet: true, bestDayStars: 25, newRecord: true,
    });
    expect(snapshot.days[1]).toEqual({
      day: '2026-12-21', streak: 6, todayStars: 0, goal: 15, goalMet: false, bestDayStars: 25, newRecord: false,
    });
  });

  it('describes the next Classic level for the preview', () => {
    const snapshot = build(INITIAL_DAILY_STREAK, { unlockedCount: 3, completedIndices: [0, 1] });
    const puzzle = PUZZLES[2]!;
    expect(snapshot.nextLevel).toEqual({
      number: 3,
      width: puzzle.width,
      height: puzzle.height,
      clues: puzzle.clues.map((clue) => [clue.row, clue.col, clue.value]),
    });
  });

  it('follows the phone appearance when the app does', () => {
    const snapshot = buildWidgetSnapshot({
      streak: INITIAL_DAILY_STREAK,
      progress: { unlockedCount: 1, completedIndices: [] },
      puzzles: PUZZLES,
      theme: null,
      labels,
      now: NOW,
    });
    expect(snapshot.theme).toBe('system');
  });

  it('is plain JSON', () => {
    const snapshot = build(INITIAL_DAILY_STREAK);
    expect(JSON.parse(JSON.stringify(snapshot))).toEqual(snapshot);
  });
});

describe('levelNumberFromWidgetUrl', () => {
  it('reads the level from a widget link', () => {
    expect(levelNumberFromWidgetUrl('rectuzzle://level/128')).toBe(128);
    expect(levelNumberFromWidgetUrl('rectuzzle:///level/7/')).toBe(7);
  });

  it('ignores anything else', () => {
    expect(levelNumberFromWidgetUrl(null)).toBeNull();
    expect(levelNumberFromWidgetUrl('rectuzzle://')).toBeNull();
    expect(levelNumberFromWidgetUrl('rectuzzle://level/0')).toBeNull();
    expect(levelNumberFromWidgetUrl('https://example.com/level/3')).toBeNull();
  });
});
