import type { TranslationFunction } from '../i18n/translate';
import type { DailyStreakState } from '../state/dailyStreak';
import type { KeyValueStorage } from '../storage/keyValue';
import { createSerialTaskQueue } from '../storage/serialTaskQueue';
import { planNotifications, type PlannedNotification } from './notificationPlan';
import type { NotificationPermission, NotificationsSdk, ScheduledMessage } from './notificationsSdk';

export const NOTIFICATION_PREFS_KEY = 'rectpuzzle.notifications.v1';
const NOTIFICATION_PREFS_VERSION = 1;

export interface NotificationPrefs {
  /** The player's choice in Settings. Needs the phone's permission too. */
  readonly enabled: boolean;
  /** "Shall I remind you of your streak?" was answered (either way). */
  readonly promptAnswered: boolean;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  enabled: true,
  promptAnswered: false,
};

export function parseNotificationPrefs(raw: string | null): NotificationPrefs {
  if (raw === null) {
    return DEFAULT_NOTIFICATION_PREFS;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return DEFAULT_NOTIFICATION_PREFS;
    }
    const r = parsed as Record<string, unknown>;
    if (r.version !== NOTIFICATION_PREFS_VERSION) {
      return DEFAULT_NOTIFICATION_PREFS;
    }
    return {
      enabled: typeof r.enabled === 'boolean' ? r.enabled : DEFAULT_NOTIFICATION_PREFS.enabled,
      promptAnswered: r.promptAnswered === true,
    };
  } catch {
    return DEFAULT_NOTIFICATION_PREFS;
  }
}

export function serializeNotificationPrefs(prefs: NotificationPrefs): string {
  return JSON.stringify({ version: NOTIFICATION_PREFS_VERSION, ...prefs });
}

export interface NotificationCenterState {
  readonly loaded: boolean;
  readonly prefs: NotificationPrefs;
  readonly permission: NotificationPermission;
  readonly supported: boolean;
}

export interface ScheduleInput {
  readonly streak: DailyStreakState;
  readonly nextLevel: number | null;
  readonly t: TranslationFunction;
}

/**
 * Streak reminders: the player's on/off choice, the phone's permission, and
 * the scheduled reminders. A failure anywhere only means no reminders; it
 * never affects play.
 */
export interface NotificationCenter {
  get(): NotificationCenterState;
  load(): Promise<void>;
  /** Re-reads the phone permission (the player may have changed it). */
  refreshPermission(): Promise<void>;
  /** Answer to "Shall I remind you?". Yes shows the system permission box. */
  answerPrompt(yes: boolean): Promise<void>;
  /** The Settings switch. Turning on may ask for permission. */
  setEnabled(enabled: boolean): Promise<void>;
  /** Plans the coming days and replaces what was scheduled before. */
  reschedule(input: ScheduleInput): Promise<void>;
  openSystemSettings(): Promise<void>;
  subscribe(listener: () => void): () => void;
}

export function messageFor(plan: PlannedNotification, t: TranslationFunction): ScheduledMessage {
  const base = { at: plan.at, kind: plan.kind };
  switch (plan.kind) {
    case 'streakAtRisk':
      return {
        ...base,
        title: t('notifications.atRisk.title', { count: plan.streak }),
        body: t(plan.starsLeft === 1 ? 'notifications.atRisk.bodyOne' : 'notifications.atRisk.body', {
          stars: plan.starsLeft,
        }),
      };
    case 'streakRescue':
      return {
        ...base,
        title: t('notifications.rescue.title'),
        body: t('notifications.rescue.body', { count: plan.streak }),
      };
    case 'milestone':
      return {
        ...base,
        title: t('notifications.milestone.title', { count: plan.streak }),
        body: t('notifications.milestone.body'),
      };
    case 'comeBack':
      return plan.level === null
        ? { ...base, title: t('notifications.comeBack.titleAllDone'), body: t('notifications.comeBack.body') }
        : {
            ...base,
            title: t('notifications.comeBack.title', { level: plan.level }),
            body: t('notifications.comeBack.body'),
          };
  }
}

export function createNotificationCenter(
  storage: KeyValueStorage,
  sdk: NotificationsSdk,
  now: () => Date = () => new Date(),
): NotificationCenter {
  const storageQueue = createSerialTaskQueue();
  const scheduleQueue = createSerialTaskQueue();
  const listeners = new Set<() => void>();
  let state: NotificationCenterState = {
    loaded: false,
    prefs: DEFAULT_NOTIFICATION_PREFS,
    permission: 'undetermined',
    supported: sdk.supported,
  };
  let loading: Promise<void> | null = null;
  let lastInput: ScheduleInput | null = null;

  const update = (patch: Partial<NotificationCenterState>) => {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  };
  const savePrefs = (prefs: NotificationPrefs) => {
    update({ prefs });
    void storageQueue
      .run(() => storage.setItem(NOTIFICATION_PREFS_KEY, serializeNotificationPrefs(prefs)))
      .catch(() => undefined);
  };
  const readPermission = async (): Promise<NotificationPermission> => {
    if (!sdk.supported) {
      return 'denied';
    }
    try {
      return await sdk.getPermission();
    } catch {
      return 'denied';
    }
  };
  const ask = async (): Promise<NotificationPermission> => {
    try {
      return await sdk.requestPermission();
    } catch {
      return 'denied';
    }
  };
  const rescheduleLast = () => (lastInput === null ? Promise.resolve() : center.reschedule(lastInput));

  const center: NotificationCenter = {
    get: () => state,
    load() {
      if (loading === null) {
        loading = (async () => {
          const prefs = await storageQueue
            .run(() => storage.getItem(NOTIFICATION_PREFS_KEY))
            .then(parseNotificationPrefs, () => DEFAULT_NOTIFICATION_PREFS);
          const permission = await readPermission();
          update({ loaded: true, prefs, permission });
        })();
      }
      return loading;
    },
    async refreshPermission() {
      await center.load();
      const permission = await readPermission();
      if (permission !== state.permission) {
        update({ permission });
        await rescheduleLast();
      }
    },
    async answerPrompt(yes) {
      await center.load();
      savePrefs({ enabled: yes, promptAnswered: true });
      if (yes && sdk.supported && state.permission === 'undetermined') {
        update({ permission: await ask() });
      }
      await rescheduleLast();
    },
    async setEnabled(enabled) {
      await center.load();
      if (enabled && sdk.supported) {
        let permission = state.permission;
        if (permission === 'undetermined') {
          permission = await ask();
          update({ permission });
        } else if (permission === 'denied') {
          // iOS shows its box only once; after a "no" only Settings can allow it.
          await center.openSystemSettings();
          return;
        }
        if (permission !== 'granted') {
          return;
        }
      }
      savePrefs({ enabled, promptAnswered: true });
      await rescheduleLast();
    },
    reschedule(input) {
      lastInput = input;
      if (!sdk.supported) {
        return Promise.resolve();
      }
      return scheduleQueue
        .run(async () => {
          await center.load();
          if (!state.prefs.enabled || state.permission !== 'granted') {
            await sdk.cancelAll();
            return;
          }
          const plans = planNotifications({
            now: now(),
            streak: input.streak,
            nextLevel: input.nextLevel,
          });
          await sdk.replaceScheduled(plans.map((plan) => messageFor(plan, input.t)));
        })
        .catch(() => undefined);
    },
    async openSystemSettings() {
      try {
        await sdk.openSystemSettings();
      } catch {
        // Nothing else to do: the row keeps saying it is off in the phone settings.
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  return center;
}

/** True when the "Shall I remind you?" card should appear now. */
export function shouldOfferNotifications(
  state: NotificationCenterState,
  goalMetToday: boolean,
): boolean {
  return (
    state.supported &&
    state.loaded &&
    goalMetToday &&
    !state.prefs.promptAnswered &&
    state.permission === 'undetermined'
  );
}
