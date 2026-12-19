import {
  enqueueClassicProgressBackupClear,
} from '../storage/classicProgressQueue';
import type { KeyValueStorage } from '../storage/keyValue';
import { enqueuePersonalBestClear } from '../storage/personalBestQueue';
import { enqueueClassicBestTimesClear } from '../storage/classicBestTimes';
import { dailyStreakFor } from './useDailyStreak';

export type ResetGameProgressStep =
  | 'tutorial'
  | 'personal-best'
  | 'classic-progress'
  | 'classic-backup'
  | 'classic-best-times'
  | 'daily-streak';

export class ResetGameProgressError extends Error {
  constructor(
    readonly step: ResetGameProgressStep,
    readonly originalError: unknown,
  ) {
    super(`Failed to reset game progress at step: ${step}.`);
    this.name = 'ResetGameProgressError';
  }
}

export interface ResetGameProgressDeps {
  readonly storage: KeyValueStorage;
  readonly resetTutorialCompletion: () => Promise<void>;
  readonly resetClassicProgress: () => Promise<void>;
}

async function runStep(
  step: ResetGameProgressStep,
  operation: () => Promise<void>,
): Promise<void> {
  try {
    await operation();
  } catch (error) {
    throw new ResetGameProgressError(step, error);
  }
}

/**
 * Resets approved game progress in a deterministic order. Every step is
 * idempotent, so a retry after a partial failure is safe. Key-value storage
 * provides no cross-key transaction; the UI must report failures and offer a
 * retry instead of claiming atomic success.
 */
export async function resetGameProgress({
  storage,
  resetTutorialCompletion,
  resetClassicProgress,
}: ResetGameProgressDeps): Promise<void> {
  await runStep('tutorial', resetTutorialCompletion);
  await runStep('personal-best', () => enqueuePersonalBestClear(storage).promise);
  await runStep('classic-progress', resetClassicProgress);
  await runStep('classic-backup', () =>
    enqueueClassicProgressBackupClear(storage).promise,
  );
  await runStep('classic-best-times', () => enqueueClassicBestTimesClear(storage));
  await runStep('daily-streak', () => dailyStreakFor(storage).clear());
}
