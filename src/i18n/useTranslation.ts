import { useContext } from 'react';

import { I18nContext, type I18nContextValue } from './context';

/**
 * Returns the active language and its bound translation function. Without a
 * mounted provider it resolves to the English fallback.
 */
export function useTranslation(): I18nContextValue {
  return useContext(I18nContext);
}
