import type { TranslationFunction } from '../i18n';
import type { EndlessEndReason, EndlessPhase } from '../state/endlessRun';
import type { PersonalBest } from '../storage/personalBest';
import type { BestLoadStatus } from './endlessResultState';

// Rounds positive time up to whole seconds so any positive remainder shows at least 0:01.
// Zero, negative, and non-finite values display 0:00.
export function formatClock(remainingMs: number): string {
  if (!Number.isFinite(remainingMs) || remainingMs <= 0) {
    return '0:00';
  }

  const totalSeconds = Math.max(1, Math.ceil(remainingMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export function runEndTitle(reason: EndlessEndReason, t: TranslationFunction): string {
  return t(reason === 'timeout' ? 'endless.result.timeUp' : 'endless.result.runEnded');
}

export function formatPersonalBestValue(
  personalBest: PersonalBest | null,
  loadStatus: BestLoadStatus,
  t: TranslationFunction,
): string {
  if (personalBest !== null) {
    return String(personalBest.bestScore);
  }
  if (loadStatus === 'loading') {
    return '…';
  }
  if (loadStatus === 'error') {
    return t('endless.best.unavailable');
  }
  return '—';
}

export function shouldFinalizeRun(
  lastFinalizedSessionId: number,
  sessionId: number,
  phase: EndlessPhase,
): boolean {
  return phase === 'finished' && lastFinalizedSessionId !== sessionId;
}
