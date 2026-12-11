import type { KeyValueStorage } from '../storage/keyValue';
import { createSerialTaskQueue, type SerialTaskQueue } from '../storage/serialTaskQueue';
import {
  backupInvalidSettings,
  loadSettings,
  saveSettings,
  type SettingsLoad,
  type SettingsRecord,
} from './settings';

export interface SettingsOperation<T> {
  readonly version: number;
  readonly promise: Promise<T>;
}

interface QueueState {
  readonly queue: SerialTaskQueue;
  nextVersion: number;
}

const queueStates = new WeakMap<KeyValueStorage, QueueState>();

function queueStateFor(storage: KeyValueStorage): QueueState {
  const existing = queueStates.get(storage);
  if (existing !== undefined) {
    return existing;
  }

  const state: QueueState = {
    queue: createSerialTaskQueue(),
    nextVersion: 1,
  };
  queueStates.set(storage, state);
  return state;
}

export function settingsQueueFor(storage: KeyValueStorage): SerialTaskQueue {
  return queueStateFor(storage).queue;
}

function enqueue<T>(storage: KeyValueStorage, task: () => Promise<T>): SettingsOperation<T> {
  const state = queueStateFor(storage);
  const version = state.nextVersion;
  state.nextVersion += 1;
  return {
    version,
    promise: state.queue.run(task),
  };
}

export function enqueueSettingsLoad(storage: KeyValueStorage): SettingsOperation<SettingsLoad> {
  return enqueue(storage, () => loadSettings(storage));
}

export function enqueueSettingsSave(
  storage: KeyValueStorage,
  record: SettingsRecord,
): SettingsOperation<void> {
  return enqueue(storage, () => saveSettings(storage, record));
}

export function enqueueInvalidSettingsBackup(
  storage: KeyValueStorage,
  raw: string,
): SettingsOperation<void> {
  return enqueue(storage, () => backupInvalidSettings(storage, raw));
}
