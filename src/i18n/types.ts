/** Languages the app can render. */
export type AppLanguage = 'en' | 'tr';

/** Values that can be substituted into a translation template. */
export type TranslationParams = Readonly<Record<string, string | number>>;
