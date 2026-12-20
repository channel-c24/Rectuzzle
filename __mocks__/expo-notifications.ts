/**
 * Manual Jest mock for `expo-notifications`: no permission yet, and nothing
 * is ever delivered. Tests of the reminder logic inject their own fake SDK.
 */
export enum IosAuthorizationStatus {
  NOT_DETERMINED = 0,
  DENIED = 1,
  AUTHORIZED = 2,
  PROVISIONAL = 3,
  EPHEMERAL = 4,
}

export enum AndroidImportance {
  DEFAULT = 5,
}

export enum SchedulableTriggerInputTypes {
  DATE = 'date',
}

const undetermined = {
  status: 'undetermined',
  granted: false,
  canAskAgain: true,
  expires: 'never',
};

export const setNotificationHandler = jest.fn();
export const getPermissionsAsync = jest.fn(async () => undetermined);
export const requestPermissionsAsync = jest.fn(async () => undetermined);
export const setNotificationChannelAsync = jest.fn(async () => null);
export const scheduleNotificationAsync = jest.fn(async () => 'id');
export const cancelAllScheduledNotificationsAsync = jest.fn(async () => undefined);
