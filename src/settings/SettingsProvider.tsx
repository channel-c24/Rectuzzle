import { createContext, useContext, type ReactNode } from 'react';

import type { KeyValueStorage } from '../storage/keyValue';
import { DEFAULT_SETTINGS } from './settings';
import { useSettingsState, type SettingsApi } from './useSettings';

const fallbackSettings: SettingsApi = {
  settings: DEFAULT_SETTINGS,
  loadStatus: 'unavailable',
  saveStatus: 'idle',
  tutorialEligibility: 'unresolved',
  setHapticsEnabled: () => undefined,
  setSoundEnabled: () => undefined,
  setLanguage: () => undefined,
  setTheme: () => undefined,
  completeClassicTutorial: () => undefined,
  markModeIntroSeen: () => undefined,
  resetClassicTutorial: () => undefined,
  resetTutorialCompletion: async () => undefined,
  subscribeSettings: (listener) => {
    listener(DEFAULT_SETTINGS);
    return () => undefined;
  },
};

const SettingsContext = createContext<SettingsApi>(fallbackSettings);

interface SettingsProviderProps {
  readonly children: ReactNode;
  readonly storage: KeyValueStorage;
}

export function SettingsProvider({ children, storage }: SettingsProviderProps) {
  const api = useSettingsState(storage);

  return <SettingsContext.Provider value={api}>{children}</SettingsContext.Provider>;
}

/**
 * Reads the nearest settings provider. Without a provider this returns defaults
 * with no-op setters so presentation tests never need real storage.
 */
export function useSettings(): SettingsApi {
  return useContext(SettingsContext);
}
