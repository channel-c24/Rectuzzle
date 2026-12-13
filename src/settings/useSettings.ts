import { useCallback, useEffect, useRef, useState } from 'react';

import type { AppLanguage } from '../i18n/types';
import type { KeyValueStorage } from '../storage/keyValue';
import type { ThemePreference } from '../ui/themeTypes';
import {
  DEFAULT_SETTINGS,
  NO_SEEN_MODE_INTROS,
  SETTINGS_VERSION,
  serializeSettings,
  type SettingsLoad,
  type SettingsRecord,
} from './settings';
import {
  enqueueInvalidSettingsBackup,
  enqueueSettingsLoad,
  enqueueSettingsSave,
} from './settingsQueue';

export type SettingsLoadStatus = 'loading' | 'ready' | 'unavailable';

export type SettingsSaveStatus = 'idle' | 'error';

export type ClassicTutorialEligibility = 'eligible' | 'ineligible' | 'unresolved';

export type IntroMode = 'classic' | 'endless';

export interface SettingsApi {
  readonly settings: SettingsRecord;
  readonly loadStatus: SettingsLoadStatus;
  readonly saveStatus: SettingsSaveStatus;
  readonly tutorialEligibility: ClassicTutorialEligibility;
  readonly setHapticsEnabled: (enabled: boolean) => void;
  readonly setSoundEnabled: (enabled: boolean) => void;
  /**
   * Persists the manual language preference through the existing settings
   * record. `null` follows the device language.
   */
  readonly setLanguage: (language: AppLanguage | null) => void;
  /** Persists the theme preference. `null` follows the device appearance. */
  readonly setTheme: (theme: ThemePreference | null) => void;
  readonly completeClassicTutorial: () => void;
  /** Remembers that the player has seen this mode's explanation screen. */
  readonly markModeIntroSeen: (mode: IntroMode) => void;
  readonly resetClassicTutorial: () => void;
  /**
   * Persists `classicTutorialCompleted = false` while preserving every other
   * field. Resolves only after the write succeeds, then updates memory.
   */
  readonly resetTutorialCompletion: () => Promise<void>;
  /**
   * Observes every effective settings transition synchronously, before the
   * corresponding React render commits. The listener is invoked once
   * immediately with the current authoritative settings. Listener failures are
   * isolated and never block settings updates or other listeners.
   */
  readonly subscribeSettings: (listener: (settings: SettingsRecord) => void) => () => void;
}

interface TouchedSettings {
  hapticsEnabled: boolean;
  soundEnabled: boolean;
  classicTutorialCompleted: boolean;
  language: boolean;
  theme: boolean;
  seenModeIntros: boolean;
}

type SettingsPatch = Partial<Omit<SettingsRecord, 'version'>>;

function createTouchedSettings(): TouchedSettings {
  return {
    hapticsEnabled: false,
    soundEnabled: false,
    classicTutorialCompleted: false,
    language: false,
    theme: false,
    seenModeIntros: false,
  };
}

function mergeHydratedSettings(
  current: SettingsRecord,
  loaded: SettingsRecord,
  touched: TouchedSettings,
): SettingsRecord {
  return {
    version: SETTINGS_VERSION,
    hapticsEnabled: touched.hapticsEnabled ? current.hapticsEnabled : loaded.hapticsEnabled,
    soundEnabled: touched.soundEnabled ? current.soundEnabled : loaded.soundEnabled,
    classicTutorialCompleted: touched.classicTutorialCompleted
      ? current.classicTutorialCompleted
      : loaded.classicTutorialCompleted,
    language: touched.language ? current.language : loaded.language,
    theme: touched.theme ? current.theme : loaded.theme,
    seenModeIntros: touched.seenModeIntros ? current.seenModeIntros : loaded.seenModeIntros,
  };
}

function sameValues(current: SettingsRecord, next: SettingsRecord): boolean {
  return (
    next.hapticsEnabled === current.hapticsEnabled &&
    next.soundEnabled === current.soundEnabled &&
    next.classicTutorialCompleted === current.classicTutorialCompleted &&
    next.language === current.language &&
    next.theme === current.theme &&
    next.seenModeIntros.classic === current.seenModeIntros.classic &&
    next.seenModeIntros.endless === current.seenModeIntros.endless
  );
}

/**
 * Owns settings hydration and persistence.
 *
 * Writes are gated on a resolved, usable read. A rejected read keeps settings
 * session-only. A missing or invalid settings record resolves tutorial
 * eligibility from the presence of Classic progress, and that inferred decision
 * is persisted before hydration reports `ready`. Because the app mounts Classic
 * progress only after `ready`, progress can never create its initial record
 * before the first-run decision is durable. If that first write fails, the hook
 * falls back to the existing safe `unavailable` state instead of reporting a
 * decision it could not store.
 *
 * `loadStatus` describes hydration only; `saveStatus` describes the most recent
 * persistence attempt for the latest settings record.
 */
export function useSettingsState(storage: KeyValueStorage): SettingsApi {
  const [settings, setSettings] = useState<SettingsRecord>(DEFAULT_SETTINGS);
  const [loadStatus, setLoadStatus] = useState<SettingsLoadStatus>('loading');
  const [saveStatus, setSaveStatus] = useState<SettingsSaveStatus>('idle');

  // Authoritative latest settings. Every mutation commits through
  // `applySettings`, so this ref is already current even when the corresponding
  // render has not committed yet. Hydration merges and save-completion checks
  // must read this ref rather than render-synchronized state.
  const settingsRef = useRef<SettingsRecord>(DEFAULT_SETTINGS);

  const touchedRef = useRef<TouchedSettings>(createTouchedSettings());
  const lastWrittenRef = useRef<string | null>(null);
  const resettingRef = useRef(false);

  // Synchronous transition observers. Each listener is isolated so a failure
  // can never block the settings commit or any other listener.
  const settingsListenersRef = useRef(new Set<(settings: SettingsRecord) => void>());

  const notifySettingsListeners = useCallback((next: SettingsRecord) => {
    for (const listener of [...settingsListenersRef.current]) {
      try {
        listener(next);
      } catch {
        // A listener failure must not break settings updates or other listeners.
      }
    }
  }, []);

  const subscribeSettings = useCallback(
    (listener: (settings: SettingsRecord) => void) => {
      settingsListenersRef.current.add(listener);
      try {
        listener(settingsRef.current);
      } catch {
        // Match update-time isolation for the immediate delivery.
      }

      return () => {
        settingsListenersRef.current.delete(listener);
      };
    },
    [],
  );

  const applySettings = useCallback(
    (next: SettingsRecord) => {
      settingsRef.current = next;
      // Notify before React schedules work so audio can invalidate pending
      // playback before any render or passive effect.
      notifySettingsListeners(next);
      setSettings(next);
    },
    [notifySettingsListeners],
  );

  useEffect(() => {
    let cancelled = false;

    async function hydrate(): Promise<void> {
      let result: SettingsLoad;
      try {
        result = await enqueueSettingsLoad(storage).promise;
      } catch {
        if (!cancelled) {
          setLoadStatus('unavailable');
        }
        return;
      }

      if (cancelled) {
        return;
      }

      if (result.status === 'error') {
        setLoadStatus('unavailable');
        return;
      }

      if (result.status === 'invalid') {
        try {
          await enqueueInvalidSettingsBackup(storage, result.raw).promise;
        } catch {
          if (!cancelled) {
            setLoadStatus('unavailable');
          }
          return;
        }

        if (cancelled) {
          return;
        }
      }

      const hydrated = mergeHydratedSettings(
        settingsRef.current,
        result.record,
        touchedRef.current,
      );

      if (result.status === 'loaded') {
        // A stored record already contains the durable tutorial decision, so it
        // must not be rewritten at startup.
        lastWrittenRef.current = serializeSettings(result.record);
      } else {
        // A missing or invalid record's tutorial decision is inferred from
        // Classic progress. Persist it before reporting `ready`: the app mounts
        // Classic progress only after `ready`, and progress must never create
        // its initial record before the first-run decision is durable.
        const serialized = serializeSettings(hydrated);
        try {
          await enqueueSettingsSave(storage, hydrated).promise;
        } catch {
          if (!cancelled) {
            // The decision is not durable. Keep it out of the tutorial path and
            // use the existing safe startup state instead of leaving the app
            // gated forever or mounting Classic progress behind an unresolved
            // first-run decision.
            applySettings(hydrated);
            setSaveStatus('error');
            setLoadStatus('unavailable');
          }
          return;
        }

        if (cancelled) {
          return;
        }

        // The initial write already stored this exact record, so the normal
        // persistence effect must not write it a second time.
        lastWrittenRef.current = serialized;
      }

      applySettings(hydrated);
      setLoadStatus('ready');
    }

    void hydrate();

    return () => {
      cancelled = true;
    };
  }, [applySettings, storage]);

  useEffect(() => {
    if (loadStatus !== 'ready' || resettingRef.current) {
      return;
    }

    const serialized = serializeSettings(settings);
    if (serialized === lastWrittenRef.current) {
      return;
    }

    // A reset may already own the authoritative value even if this effect
    // belongs to an older render. Do not persist the stale record over it.
    if (serializeSettings(settingsRef.current) !== serialized) {
      return;
    }

    lastWrittenRef.current = serialized;
    enqueueSettingsSave(storage, settings).promise.then(
      () => {
        // Only a save of the latest record may clear a previous failure. An
        // older successful write must not hide a newer pending change's error.
        if (serializeSettings(settingsRef.current) === serialized) {
          setSaveStatus('idle');
        }
      },
      () => {
        if (lastWrittenRef.current === serialized) {
          lastWrittenRef.current = null;
        }
        // A failure for a superseded record is not the user's latest value.
        if (serializeSettings(settingsRef.current) === serialized) {
          setSaveStatus('error');
        }
      },
    );
  }, [loadStatus, settings, storage]);

  const updateSettings = useCallback(
    (patch: SettingsPatch) => {
      const current = settingsRef.current;
      const next: SettingsRecord = { ...current, ...patch };
      if (sameValues(current, next)) {
        return;
      }
      applySettings(next);
    },
    [applySettings],
  );

  const setHapticsEnabled = useCallback(
    (enabled: boolean) => {
      touchedRef.current.hapticsEnabled = true;
      updateSettings({ hapticsEnabled: enabled });
    },
    [updateSettings],
  );

  const setSoundEnabled = useCallback(
    (enabled: boolean) => {
      touchedRef.current.soundEnabled = true;
      updateSettings({ soundEnabled: enabled });
    },
    [updateSettings],
  );

  const setLanguage = useCallback(
    (language: AppLanguage | null) => {
      touchedRef.current.language = true;
      updateSettings({ language });
    },
    [updateSettings],
  );

  const setTheme = useCallback(
    (theme: ThemePreference | null) => {
      touchedRef.current.theme = true;
      updateSettings({ theme });
    },
    [updateSettings],
  );

  const completeClassicTutorial = useCallback(() => {
    touchedRef.current.classicTutorialCompleted = true;
    updateSettings({ classicTutorialCompleted: true });
  }, [updateSettings]);

  const markModeIntroSeen = useCallback(
    (mode: IntroMode) => {
      touchedRef.current.seenModeIntros = true;
      updateSettings({
        seenModeIntros: { ...settingsRef.current.seenModeIntros, [mode]: true },
      });
    },
    [updateSettings],
  );

  const resetClassicTutorial = useCallback(() => {
    // Replaying the tutorial also brings back both mode explanations, so the
    // mode the replay did not start from explains itself again.
    touchedRef.current.classicTutorialCompleted = true;
    touchedRef.current.seenModeIntros = true;
    updateSettings({ classicTutorialCompleted: false, seenModeIntros: NO_SEEN_MODE_INTROS });
  }, [updateSettings]);

  const resetTutorialCompletion = useCallback(async () => {
    if (loadStatus !== 'ready') {
      throw new Error('Settings are not ready to reset.');
    }

    touchedRef.current.classicTutorialCompleted = true;
    touchedRef.current.seenModeIntros = true;
    const current = settingsRef.current;
    if (
      !current.classicTutorialCompleted &&
      !current.seenModeIntros.classic &&
      !current.seenModeIntros.endless
    ) {
      return;
    }

    const next: SettingsRecord = {
      ...current,
      classicTutorialCompleted: false,
      seenModeIntros: NO_SEEN_MODE_INTROS,
    };
    const serialized = serializeSettings(next);

    // Prevent older render effects from writing a stale settings record while
    // the reset write is queued.
    resettingRef.current = true;
    try {
      await enqueueSettingsSave(storage, next).promise;
    } catch (error) {
      resettingRef.current = false;
      setSaveStatus('error');
      throw error;
    }
    resettingRef.current = false;

    lastWrittenRef.current = serialized;
    applySettings(next);
    setSaveStatus('idle');
  }, [applySettings, loadStatus, storage]);

  const tutorialEligibility: ClassicTutorialEligibility =
    loadStatus === 'ready'
      ? settings.classicTutorialCompleted
        ? 'ineligible'
        : 'eligible'
      : 'unresolved';

  return {
    settings,
    loadStatus,
    saveStatus,
    tutorialEligibility,
    setHapticsEnabled,
    setSoundEnabled,
    setLanguage,
    setTheme,
    completeClassicTutorial,
    markModeIntroSeen,
    resetClassicTutorial,
    resetTutorialCompletion,
    subscribeSettings,
  };
}
