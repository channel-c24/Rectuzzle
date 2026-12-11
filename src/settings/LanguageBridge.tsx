import { useMemo, type ReactNode } from 'react';

import { detectSystemLanguage, I18nProvider, type AppLanguage } from '../i18n';
import { useSettings } from './SettingsProvider';

interface LanguageBridgeProps {
  readonly children: ReactNode;
  /**
   * Test seam for the device locale. Production uses the existing system
   * detector, which safely falls back to English when detection fails.
   */
  readonly detectLanguage?: () => AppLanguage;
}

/**
 * Resolves the effective language and supplies it to the i18n provider.
 *
 * A persisted manual preference always wins; `null` (the default, including
 * records written before the field existed) follows the device language. The
 * device locale is detected once per mount, and a preference change flows
 * through the settings context so consumers re-render with the new language.
 */
export function LanguageBridge({
  children,
  detectLanguage = detectSystemLanguage,
}: LanguageBridgeProps) {
  const { settings } = useSettings();
  const systemLanguage = useMemo(() => detectLanguage(), [detectLanguage]);

  return <I18nProvider language={settings.language ?? systemLanguage}>{children}</I18nProvider>;
}
