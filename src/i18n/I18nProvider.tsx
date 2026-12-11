import { useMemo, type ReactNode } from 'react';

import { I18nContext, type I18nContextValue } from './context';
import { DICTIONARIES } from './dictionaries';
import { createTranslator } from './translate';
import type { AppLanguage } from './types';

export interface I18nProviderProps {
  readonly children: ReactNode;
  /**
   * Resolved language. Defaults to English until a later phase wires the
   * existing SettingsProvider's persisted preference into this provider.
   */
  readonly language?: AppLanguage;
}

/**
 * Supplies the active language and a bound translation function.
 *
 * The provider is deliberately independent from SettingsProvider: it accepts a
 * resolved language so the settings integration can stay a thin parent in a
 * later phase. It is not mounted in App.tsx during FAZ 0.
 */
export function I18nProvider({ children, language = 'en' }: I18nProviderProps) {
  const value = useMemo<I18nContextValue>(
    () => ({
      language,
      t: createTranslator(DICTIONARIES, language),
    }),
    [language],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
