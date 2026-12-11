import type { AppLanguage } from './types';

const TURKISH_LOCALE_PATTERN = /^tr(?:[-_]|$)/i;

/**
 * Maps a raw locale identifier to a supported language.
 *
 * Turkish variants (`tr`, `tr-TR`, `tr_TR`) resolve to `tr`; every other or
 * malformed value resolves to `en`.
 */
export function normalizeLocale(locale: string | null | undefined): AppLanguage {
  if (typeof locale !== 'string') {
    return 'en';
  }

  return TURKISH_LOCALE_PATTERN.test(locale.trim()) ? 'tr' : 'en';
}

/**
 * Runs a locale resolver and normalizes its result, falling back to English
 * when the resolver throws or returns an unusable value.
 */
export function resolveLanguage(resolveLocale: () => string): AppLanguage {
  try {
    return normalizeLocale(resolveLocale());
  } catch {
    return 'en';
  }
}

function readDeviceLocale(): string {
  return Intl.DateTimeFormat().resolvedOptions().locale;
}

/**
 * Detects the device language with runtime APIs only (no new dependency).
 *
 * `Intl` ships with the current Hermes runtime; any failure while reading it
 * safely resolves to English.
 */
export function detectSystemLanguage(): AppLanguage {
  return resolveLanguage(readDeviceLocale);
}
