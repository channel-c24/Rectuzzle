import type { AppLanguage } from '../i18n/types';
import type { ThemePreference } from '../ui/themeTypes';
import { CLASSIC_PROGRESS_KEY } from '../storage/classicProgress';
import type { KeyValueStorage } from '../storage/keyValue';

export const SETTINGS_KEY = 'rectpuzzle.settings.v1';
export const SETTINGS_VERSION = 1;
export const SETTINGS_BACKUP_KEY = 'rectpuzzle.settings.v1.corrupt';

export interface SettingsRecord {
  readonly version: 1;
  readonly hapticsEnabled: boolean;
  readonly soundEnabled: boolean;
  readonly classicTutorialCompleted: boolean;
  /** `null` follows the device language; otherwise the manual preference. */
  readonly language: AppLanguage | null;
  /** `null` follows the device appearance; otherwise the manual theme. */
  readonly theme: ThemePreference | null;
  /**
   * Which mode explanation screens ("Classic Mode", "Endless Mode") the
   * player has already seen. The tutorial is shared by both modes, so the
   * mode the player did not start it from still shows its explanation once.
   */
  readonly seenModeIntros: SeenModeIntros;
}

export interface SeenModeIntros {
  readonly classic: boolean;
  readonly endless: boolean;
}

export const NO_SEEN_MODE_INTROS: SeenModeIntros = { classic: false, endless: false };

export const DEFAULT_SETTINGS: SettingsRecord = {
  version: SETTINGS_VERSION,
  hapticsEnabled: true,
  soundEnabled: true,
  classicTutorialCompleted: false,
  language: null,
  // Existing players keep the original dark look until they pick another one.
  theme: 'dark',
  seenModeIntros: NO_SEEN_MODE_INTROS,
};

export type SettingsLoad =
  | { readonly status: 'missing'; readonly record: SettingsRecord }
  | { readonly status: 'loaded'; readonly record: SettingsRecord }
  | { readonly status: 'invalid'; readonly raw: string; readonly record: SettingsRecord }
  | { readonly status: 'error' };

function hasBoolean(
  record: Record<string, unknown>,
  key: 'hapticsEnabled' | 'soundEnabled' | 'classicTutorialCompleted',
): boolean {
  return typeof record[key] === 'boolean';
}

/**
 * Normalizes a persisted language preference.
 *
 * Missing values (records written before the field existed) and unsupported
 * values both resolve to `null`, which means "follow the device language".
 * Unlike the boolean fields, an unusable language never invalidates the whole
 * record because that would discard unrelated settings during recovery.
 */
function parseLanguage(value: unknown): AppLanguage | null {
  return value === 'en' || value === 'tr' ? value : null;
}

/**
 * Parses a persisted settings record.
 *
 * The parser is intentionally strict: every boolean field must be a boolean
 * and the version must match exactly. Unknown versions are treated as invalid
 * so the caller can back them up instead of silently replacing them. The
 * language field is the one additive exception: it is normalized rather than
 * rejected so a bad language value cannot corrupt the other settings.
 */
/**
 * Normalizes a persisted theme preference. Records written before the field
 * existed keep the original dark theme; an explicit `null` follows the device.
 */
function parseTheme(value: unknown): ThemePreference | null {
  if (value === null) {
    return null;
  }
  return value === 'light' ? 'light' : 'dark';
}

/**
 * Normalizes the seen mode explanations. Records written before the field
 * existed, and unusable values, mean nothing has been seen yet; like the
 * language, a bad value never invalidates the other settings.
 */
function parseSeenModeIntros(value: unknown): SeenModeIntros {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return NO_SEEN_MODE_INTROS;
  }
  const record = value as Record<string, unknown>;
  return { classic: record.classic === true, endless: record.endless === true };
}

export function parseSettings(raw: string | null): SettingsRecord | null {
  if (raw === null) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return null;
  }

  const record = parsed as Record<string, unknown>;
  if (record.version !== SETTINGS_VERSION) {
    return null;
  }

  if (
    !hasBoolean(record, 'hapticsEnabled') ||
    !hasBoolean(record, 'soundEnabled') ||
    !hasBoolean(record, 'classicTutorialCompleted')
  ) {
    return null;
  }

  return {
    version: SETTINGS_VERSION,
    hapticsEnabled: record.hapticsEnabled as boolean,
    soundEnabled: record.soundEnabled as boolean,
    classicTutorialCompleted: record.classicTutorialCompleted as boolean,
    language: parseLanguage(record.language),
    theme: parseTheme(record.theme),
    seenModeIntros: parseSeenModeIntros(record.seenModeIntros),
  };
}

export function serializeSettings(record: SettingsRecord): string {
  if (record.version !== SETTINGS_VERSION) {
    throw new TypeError('Unsupported settings version.');
  }
  if (
    typeof record.hapticsEnabled !== 'boolean' ||
    typeof record.soundEnabled !== 'boolean' ||
    typeof record.classicTutorialCompleted !== 'boolean'
  ) {
    throw new TypeError('Settings values must be booleans.');
  }
  if (record.language !== null && record.language !== 'en' && record.language !== 'tr') {
    throw new TypeError('Settings language must be "en", "tr", or null.');
  }
  if (record.theme !== null && record.theme !== 'dark' && record.theme !== 'light') {
    throw new TypeError('Settings theme must be "dark", "light", or null.');
  }
  if (
    typeof record.seenModeIntros?.classic !== 'boolean' ||
    typeof record.seenModeIntros?.endless !== 'boolean'
  ) {
    throw new TypeError('Settings seen mode intros must be booleans.');
  }

  return JSON.stringify({
    version: SETTINGS_VERSION,
    hapticsEnabled: record.hapticsEnabled,
    soundEnabled: record.soundEnabled,
    classicTutorialCompleted: record.classicTutorialCompleted,
    language: record.language,
    theme: record.theme,
    seenModeIntros: {
      classic: record.seenModeIntros.classic,
      endless: record.seenModeIntros.endless,
    },
  });
}

function settingsForInstall(classicProgressExists: boolean): SettingsRecord {
  return {
    ...DEFAULT_SETTINGS,
    classicTutorialCompleted: classicProgressExists,
  };
}

async function defaultSettingsForStorage(storage: KeyValueStorage): Promise<SettingsRecord | null> {
  let classicProgressRaw: string | null;
  try {
    classicProgressRaw = await storage.getItem(CLASSIC_PROGRESS_KEY);
  } catch {
    return null;
  }

  return settingsForInstall(classicProgressRaw !== null);
}

export async function backupInvalidSettings(
  storage: KeyValueStorage,
  raw: string,
): Promise<void> {
  await storage.setItem(SETTINGS_BACKUP_KEY, raw);
}

/**
 * Loads settings without ever writing unless the caller explicitly saves.
 *
 * A missing settings record is new only when the Classic progress key is
 * confirmed missing. An unreadable Classic progress key leaves tutorial
 * eligibility unresolved, so the load reports an error instead of guessing.
 */
export async function loadSettings(storage: KeyValueStorage): Promise<SettingsLoad> {
  let raw: string | null;
  try {
    raw = await storage.getItem(SETTINGS_KEY);
  } catch {
    return { status: 'error' };
  }

  if (raw !== null) {
    const record = parseSettings(raw);
    if (record !== null) {
      return { status: 'loaded', record };
    }

    const fallback = await defaultSettingsForStorage(storage);
    return fallback === null
      ? { status: 'error' }
      : { status: 'invalid', raw, record: fallback };
  }

  const fallback = await defaultSettingsForStorage(storage);
  return fallback === null
    ? { status: 'error' }
    : { status: 'missing', record: fallback };
}

export async function saveSettings(
  storage: KeyValueStorage,
  record: SettingsRecord,
): Promise<void> {
  const serialized = serializeSettings(record);
  await storage.setItem(SETTINGS_KEY, serialized);
}
