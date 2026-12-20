import { INITIAL_DAILY_STREAK, type DailyStreakState } from '../../src/state/dailyStreak';
import {
  isQuietHour,
  nextUnsolvedLevel,
  planNotifications,
  type PlannedNotification,
} from '../../src/notifications/notificationPlan';
import {
  DEFAULT_NOTIFICATION_PREFS,
  NOTIFICATION_PREFS_KEY,
  createNotificationCenter,
  messageFor,
  parseNotificationPrefs,
  shouldOfferNotifications,
} from '../../src/notifications/notificationCenter';
import type {
  NotificationPermission,
  NotificationsSdk,
  ScheduledMessage,
} from '../../src/notifications/notificationsSdk';
import { DICTIONARIES } from '../../src/i18n/dictionaries';
import { createTranslator } from '../../src/i18n/translate';
import type { KeyValueStorage } from '../../src/storage/keyValue';

const at = (day: string, hour: number, minute = 0) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y!, m! - 1, d!, hour, minute);
};

function streak(patch: Partial<DailyStreakState>): DailyStreakState {
  return { ...INITIAL_DAILY_STREAK, ...patch };
}

function summary(plans: PlannedNotification[]) {
  return plans.map((p) => {
    const day = `${p.at.getFullYear()}-${String(p.at.getMonth() + 1).padStart(2, '0')}-${String(p.at.getDate()).padStart(2, '0')}`;
    return `${day} ${p.at.getHours()}:00 ${p.kind}`;
  });
}

describe('planNotifications', () => {
  it('only plans come-back reminders for a player with no streak', () => {
    const plans = planNotifications({ now: at('2026-12-20', 14), streak: INITIAL_DAILY_STREAK, nextLevel: 128 });
    expect(summary(plans)).toEqual(['2026-12-23 19:00 comeBack', '2026-12-30 19:00 comeBack']);
    expect(plans[0]!.level).toBe(128);
  });

  it('warns at 20:00 when the streak is alive and today\'s goal is not met', () => {
    const state = streak({ dayKey: '2026-12-20', todayStars: 6, currentStreak: 12, longestStreak: 12, lastGoalDay: '2026-12-19' });
    const plans = planNotifications({ now: at('2026-12-20', 14), streak: state, nextLevel: 5 });
    expect(summary(plans)).toEqual([
      '2026-12-20 20:00 streakAtRisk',
      '2026-12-21 10:00 streakRescue',
      '2026-12-23 19:00 comeBack',
      '2026-12-30 19:00 comeBack',
    ]);
    expect(plans[0]).toMatchObject({ streak: 12, starsLeft: 14 });
  });

  it('does not warn about today once 20:00 has passed', () => {
    const state = streak({ currentStreak: 3, longestStreak: 3, lastGoalDay: '2026-12-19' });
    const plans = planNotifications({ now: at('2026-12-20', 20, 30), streak: state, nextLevel: 5 });
    expect(summary(plans)[0]).toBe('2026-12-21 10:00 streakRescue');
  });

  it('after today\'s goal, warns tomorrow evening and offers the rescue the day after', () => {
    const state = streak({ dayKey: '2026-12-20', todayStars: 15, currentStreak: 5, longestStreak: 5, lastGoalDay: '2026-12-20' });
    const plans = planNotifications({ now: at('2026-12-20', 14), streak: state, nextLevel: 5 });
    expect(summary(plans)).toEqual([
      '2026-12-21 20:00 streakAtRisk',
      '2026-12-22 10:00 streakRescue',
      '2026-12-23 19:00 comeBack',
      '2026-12-30 19:00 comeBack',
    ]);
    expect(plans[0]).toMatchObject({ streak: 5, starsLeft: 15 });
  });

  it('celebrates a milestone the same evening', () => {
    const state = streak({ dayKey: '2026-12-20', todayStars: 20, currentStreak: 30, longestStreak: 30, lastGoalDay: '2026-12-20' });
    const plans = planNotifications({ now: at('2026-12-20', 14), streak: state, nextLevel: 5 });
    expect(summary(plans)[0]).toBe('2026-12-20 20:00 milestone');
    expect(plans[0]!.streak).toBe(30);
  });

  it('skips the rescue during its once-a-week cooldown', () => {
    const state = streak({ currentStreak: 9, longestStreak: 9, lastGoalDay: '2026-12-20', lastRescueDay: '2026-12-18' });
    const plans = planNotifications({ now: at('2026-12-20', 14), streak: state, nextLevel: 5 });
    expect(plans.some((p) => p.kind === 'streakRescue')).toBe(false);
  });

  it('never plans more than one a day, nor at night', () => {
    const state = streak({ currentStreak: 9, longestStreak: 9, lastGoalDay: '2026-12-19' });
    for (let hour = 0; hour < 24; hour += 1) {
      const plans = planNotifications({ now: at('2026-12-20', hour), streak: state, nextLevel: 1 });
      const days = summary(plans).map((s) => s.slice(0, 10));
      expect(new Set(days).size).toBe(days.length);
      expect(plans.every((p) => !isQuietHour(p.at))).toBe(true);
      expect(plans.every((p) => p.at.getTime() > at('2026-12-20', hour).getTime())).toBe(true);
    }
  });
});

describe('nextUnsolvedLevel', () => {
  it('returns the first gap, or null when everything is solved', () => {
    expect(nextUnsolvedLevel([], 10)).toBe(1);
    expect(nextUnsolvedLevel([0, 1, 3], 10)).toBe(3);
    expect(nextUnsolvedLevel([0, 1], 2)).toBeNull();
  });
});

describe('notification texts', () => {
  const tr = createTranslator(DICTIONARIES, 'tr');
  const base = { at: new Date(), streak: 12, starsLeft: 4, level: 128 };
  it('reads naturally in Turkish', () => {
    expect(messageFor({ ...base, kind: 'streakAtRisk' }, tr)).toMatchObject({
      title: '🔥 12 günlük serin tehlikede!',
      body: 'Bugünkü hedefe 4 yıldız kaldı. Gece yarısına kadar vaktin var.',
    });
    expect(messageFor({ ...base, kind: 'comeBack' }, tr).title).toBe('Bölüm 128 seni bekliyor 🧩');
    expect(messageFor({ ...base, kind: 'comeBack', level: null }, tr).title).toBe('Yeni bir bulmaca seni bekliyor 🧩');
    expect(messageFor({ ...base, kind: 'milestone', streak: 30 }, tr).title).toBe('🎉 Tebrikler, 30 günlük seri!');
  });
});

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

function fakeSdk(permission: NotificationPermission, answer: NotificationPermission = 'granted') {
  const sdk = {
    supported: true,
    permission,
    scheduled: [] as ScheduledMessage[],
    asked: 0,
    settingsOpened: 0,
    getPermission: async () => sdk.permission,
    requestPermission: async () => {
      sdk.asked += 1;
      sdk.permission = answer;
      return answer;
    },
    replaceScheduled: async (messages: readonly ScheduledMessage[]) => {
      sdk.scheduled = [...messages];
    },
    cancelAll: async () => {
      sdk.scheduled = [];
    },
    openSystemSettings: async () => {
      sdk.settingsOpened += 1;
    },
  };
  return sdk satisfies NotificationsSdk;
}

describe('notification center', () => {
  const t = createTranslator(DICTIONARIES, 'en');
  const alive = streak({ currentStreak: 4, longestStreak: 4, lastGoalDay: '2026-12-20' });
  const now = () => at('2026-12-20', 14);

  it('offers the prompt once, after the goal, and only while permission is undecided', async () => {
    const storage = memoryStorage();
    const sdk = fakeSdk('undetermined');
    const center = createNotificationCenter(storage, sdk, now);
    await center.load();
    expect(shouldOfferNotifications(center.get(), false)).toBe(false);
    expect(shouldOfferNotifications(center.get(), true)).toBe(true);

    await center.answerPrompt(true);
    expect(sdk.asked).toBe(1);
    expect(shouldOfferNotifications(center.get(), true)).toBe(false);
    expect(parseNotificationPrefs(storage.data[NOTIFICATION_PREFS_KEY] ?? null)).toEqual({
      enabled: true,
      promptAnswered: true,
    });
  });

  it('"Not now" never shows the system box and schedules nothing', async () => {
    const sdk = fakeSdk('undetermined');
    const center = createNotificationCenter(memoryStorage(), sdk, now);
    await center.reschedule({ streak: alive, nextLevel: 3, t });
    await center.answerPrompt(false);
    expect(sdk.asked).toBe(0);
    expect(sdk.scheduled).toEqual([]);
    expect(center.get().prefs.enabled).toBe(false);
  });

  it('schedules once permission is granted and clears when switched off', async () => {
    const sdk = fakeSdk('granted');
    const center = createNotificationCenter(memoryStorage(), sdk, now);
    await center.reschedule({ streak: alive, nextLevel: 3, t });
    expect(sdk.scheduled.map((m) => m.kind)).toEqual(['streakAtRisk', 'streakRescue', 'comeBack', 'comeBack']);
    expect(sdk.scheduled[0]!.title).toBe('🔥 Your 4-day streak is at risk!');

    await center.setEnabled(false);
    expect(sdk.scheduled).toEqual([]);
    await center.setEnabled(true);
    expect(sdk.scheduled).toHaveLength(4);
  });

  it('opens phone settings when the permission was refused', async () => {
    const sdk = fakeSdk('denied');
    const center = createNotificationCenter(memoryStorage(), sdk, now);
    await center.setEnabled(true);
    expect(sdk.settingsOpened).toBe(1);
    expect(sdk.asked).toBe(0);
  });

  it('reads unknown saved data as defaults', () => {
    expect(parseNotificationPrefs('nope')).toEqual(DEFAULT_NOTIFICATION_PREFS);
    expect(parseNotificationPrefs(JSON.stringify({ version: 9, enabled: false }))).toEqual(DEFAULT_NOTIFICATION_PREFS);
  });
});
