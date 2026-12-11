import { createContext } from 'react';

import { DICTIONARIES } from './dictionaries';
import { createTranslator, type TranslationFunction } from './translate';
import type { AppLanguage } from './types';

export interface I18nContextValue {
  readonly language: AppLanguage;
  readonly t: TranslationFunction;
}

/**
 * English provider-free fallback so components remain independently testable
 * and render deterministically before a provider is mounted.
 */
export const ENGLISH_FALLBACK: I18nContextValue = {
  language: 'en',
  t: createTranslator(DICTIONARIES, 'en'),
};

export const I18nContext = createContext<I18nContextValue>(ENGLISH_FALLBACK);
