import {
  CLASSIC_PROGRESS_BACKUP_KEY,
  backupInvalidClassicProgress,
  loadClassicProgress,
  saveClassicProgress,
  type ClassicProgressLoad,
  type ClassicProgressRecord,
} from './classicProgress';
import type { KeyValueStorage } from './keyValue';
import { createSerialTaskQueue, type SerialTaskQueue } from './serialTaskQueue';

export interface ClassicProgressOperation<T> {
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

export function classicProgressQueueFor(storage: KeyValueStorage): SerialTaskQueue {
  return queueStateFor(storage).queue;
}

function enqueue<T>(
  storage: KeyValueStorage,
  task: () => Promise<T>,
): ClassicProgressOperation<T> {
  const state = queueStateFor(storage);
  const version = state.nextVersion;
  state.nextVersion += 1;
  return {
    version,
    promise: state.queue.run(task),
  };
}

export function enqueueClassicProgressLoad(
  storage: KeyValueStorage,
): ClassicProgressOperation<ClassicProgressLoad> {
  return enqueue(storage, () => loadClassicProgress(storage));
}

export function enqueueClassicProgressSave(
  storage: KeyValueStorage,
  record: ClassicProgressRecord,
): ClassicProgressOperation<void> {
  return enqueue(storage, () => saveClassicProgress(storage, record));
}

export function enqueueInvalidClassicProgressBackup(
  storage: KeyValueStorage,
  raw: string,
): ClassicProgressOperation<void> {
  return enqueue(storage, () => backupInvalidClassicProgress(storage, raw));
}

export function enqueueClassicProgressBackupClear(
  storage: KeyValueStorage,
): ClassicProgressOperation<void> {
  return enqueue(storage, () => storage.removeItem(CLASSIC_PROGRESS_BACKUP_KEY));
}
