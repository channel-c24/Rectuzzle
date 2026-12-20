import * as Notifications from 'expo-notifications';
import { AndroidImportance, IosAuthorizationStatus } from 'expo-notifications';
import { AppState, Linking, Platform } from 'react-native';

export type NotificationPermission = 'granted' | 'denied' | 'undetermined';

export interface ScheduledMessage {
  readonly at: Date;
  readonly title: string;
  readonly body: string;
  readonly kind: string;
}

/** The phone's notification scheduler, kept behind a small surface for tests. */
export interface NotificationsSdk {
  readonly supported: boolean;
  getPermission(): Promise<NotificationPermission>;
  /** Shows the system permission box (once per install on iOS). */
  requestPermission(): Promise<NotificationPermission>;
  /** Replaces every reminder this app has scheduled. */
  replaceScheduled(messages: readonly ScheduledMessage[]): Promise<void>;
  cancelAll(): Promise<void>;
  /** Opens this app's page in the phone settings. */
  openSystemSettings(): Promise<void>;
}

const ANDROID_CHANNEL_ID = 'streak';

let configured = false;

function configureOnce(): void {
  if (configured) {
    return;
  }
  configured = true;
  // A reminder that fires while the game is open is not shown: the player is
  // already playing, and the screen shows the same information.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: AppState.currentState !== 'active',
      shouldShowList: AppState.currentState !== 'active',
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

function toPermission(result: Notifications.NotificationPermissionsStatus): NotificationPermission {
  if (result.granted) {
    return 'granted';
  }
  const iosStatus = result.ios?.status;
  if (
    iosStatus === IosAuthorizationStatus.PROVISIONAL ||
    iosStatus === IosAuthorizationStatus.EPHEMERAL
  ) {
    return 'granted';
  }
  return result.canAskAgain && result.status !== 'denied' ? 'undetermined' : 'denied';
}

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') {
    return;
  }
  await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
    name: 'Daily streak',
    importance: AndroidImportance.DEFAULT,
  });
}

export const notificationsSdk: NotificationsSdk = {
  supported: true,
  async getPermission() {
    configureOnce();
    return toPermission(await Notifications.getPermissionsAsync());
  },
  async requestPermission() {
    configureOnce();
    // Android 13+ only shows the permission box once a channel exists.
    await ensureAndroidChannel();
    return toPermission(
      await Notifications.requestPermissionsAsync({
        ios: { allowAlert: true, allowBadge: false, allowSound: true },
      }),
    );
  },
  async replaceScheduled(messages) {
    configureOnce();
    await Notifications.cancelAllScheduledNotificationsAsync();
    await ensureAndroidChannel();
    for (const message of messages) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: message.title,
          body: message.body,
          sound: 'default',
          data: { kind: message.kind },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: message.at,
          channelId: ANDROID_CHANNEL_ID,
        },
      });
    }
  },
  async cancelAll() {
    await Notifications.cancelAllScheduledNotificationsAsync();
  },
  openSystemSettings: () => Linking.openSettings(),
};
