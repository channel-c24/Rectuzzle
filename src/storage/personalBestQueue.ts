import type { KeyValueStorage } from './keyValue';
import {
  clearPersonalBest,
  loadPersonalBest,
  recordPersonalBestOutcome,
  type PersonalBest,
  type PersonalBestOutcome,
} from './personalBest';
import { createSerialTaskQueue, type SerialTaskQueue } from './serialTaskQueue';

export interface PersonalBestOperation<T> {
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

export function personalBestQueueFor(storage: KeyValueStorage): SerialTaskQueue {
  return queueStateFor(storage).queue;
}

function enqueue<T>(
  storage: KeyValueStorage,
  task: () => Promise<T>,
): PersonalBestOperation<T> {
  const state = queueStateFor(storage);
  const version = state.nextVersion;
  state.nextVersion += 1;
  return {
    version,
    promise: state.queue.run(task),
  };
}

export function enqueuePersonalBestLoad(
  storage: KeyValueStorage,
): PersonalBestOperation<PersonalBest> {
  return enqueue(storage, () => loadPersonalBest(storage));
}

export function enqueuePersonalBestRecord(
  storage: KeyValueStorage,
  runScore: number,
): PersonalBestOperation<PersonalBestOutcome> {
  return enqueue(storage, () => recordPersonalBestOutcome(storage, runScore));
}

export function enqueuePersonalBestClear(
  storage: KeyValueStorage,
): PersonalBestOperation<void> {
  return enqueue(storage, () => clearPersonalBest(storage));
}
