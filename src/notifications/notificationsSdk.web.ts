import type { NotificationsSdk } from './notificationsSdk';

export type { NotificationPermission, NotificationsSdk, ScheduledMessage } from './notificationsSdk';

/** The web build (used for store screenshots) has no notifications. */
export const notificationsSdk: NotificationsSdk = {
  supported: false,
  getPermission: () => Promise.resolve('denied'),
  requestPermission: () => Promise.resolve('denied'),
  replaceScheduled: () => Promise.resolve(),
  cancelAll: () => Promise.resolve(),
  openSystemSettings: () => Promise.resolve(),
};
