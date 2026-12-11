import type { EndlessRunState } from '../state/endlessRun';
import type { KeyValueStorage } from './keyValue';
import { createSerialTaskQueue, type SerialTaskQueue } from './serialTaskQueue';
import {
  clearSuspendedEndlessRun,
  loadSuspendedEndlessRun,
  saveSuspendedEndlessRun,
  type SuspendedEndlessRunLoad,
} from './suspendedEndlessRun';

export interface SuspendedEndlessRunOperation<T> {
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

function enqueue<T>(
  storage: KeyValueStorage,
  task: () => Promise<T>,
): SuspendedEndlessRunOperation<T> {
  const state = queueStateFor(storage);
  const version = state.nextVersion;
  state.nextVersion += 1;
  return {
    version,
    promise: state.queue.run(task),
  };
}

export function enqueueSuspendedEndlessRunLoad(
  storage: KeyValueStorage,
): SuspendedEndlessRunOperation<SuspendedEndlessRunLoad> {
  return enqueue(storage, () => loadSuspendedEndlessRun(storage));
}

export function enqueueSuspendedEndlessRunSave(
  storage: KeyValueStorage,
  run: EndlessRunState,
): SuspendedEndlessRunOperation<void> {
  return enqueue(storage, () => saveSuspendedEndlessRun(storage, run));
}

export function enqueueSuspendedEndlessRunClear(
  storage: KeyValueStorage,
): SuspendedEndlessRunOperation<void> {
  return enqueue(storage, () => clearSuspendedEndlessRun(storage));
}
