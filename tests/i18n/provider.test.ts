import * as React from 'react';
import { act } from 'react';
import { Text } from 'react-native';

import { ENGLISH_FALLBACK } from '../../src/i18n/context';
import { I18nProvider } from '../../src/i18n/I18nProvider';
import type { AppLanguage } from '../../src/i18n/types';
import { useTranslation } from '../../src/i18n/useTranslation';
import { findByTestID, renderTree, textOf } from '../support/testRenderer';

function Probe() {
  const { language, t } = useTranslation();
  return React.createElement(
    Text,
    { testID: 'probe' },
    `${language}|${t('common.progress', { current: 3, total: 7 })}`,
  );
}

async function renderProbe(element: React.ReactElement): Promise<string> {
  const mounted = await renderTree(element);
  try {
    return textOf(findByTestID(mounted.container, 'probe'));
  } finally {
    mounted.unmount();
  }
}

describe('useTranslation', () => {
  it('uses the English fallback without a provider', async () => {
    expect(await renderProbe(React.createElement(Probe))).toBe('en|3 of 7');
  });

  it('exposes the fallback value directly', () => {
    expect(ENGLISH_FALLBACK.language).toBe('en');
    expect(ENGLISH_FALLBACK.t('app.name')).toBe('Rectuzzle');
  });
});

describe('I18nProvider', () => {
  it('provides the selected language and translations', async () => {
    const text = await renderProbe(
      React.createElement(I18nProvider, {
        language: 'en',
        children: React.createElement(Probe),
      }),
    );
    expect(text).toBe('en|3 of 7');
  });

  it('translates through the Turkish dictionary', async () => {
    const text = await renderProbe(
      React.createElement(I18nProvider, {
        language: 'tr',
        children: React.createElement(Probe),
      }),
    );
    expect(text).toBe('tr|3 / 7');
  });

  it('defaults to English when no language is supplied', async () => {
    const text = await renderProbe(
      React.createElement(I18nProvider, {
        children: React.createElement(Probe),
      }),
    );
    expect(text).toBe('en|3 of 7');
  });

  it('re-renders consumers when the language prop changes', async () => {
    let changeLanguage: ((language: AppLanguage) => void) | null = null;

    function Harness() {
      const [language, setLanguage] = React.useState<AppLanguage>('en');
      changeLanguage = setLanguage;
      return React.createElement(I18nProvider, {
        language,
        children: React.createElement(Probe),
      });
    }

    const mounted = await renderTree(React.createElement(Harness));

    try {
      expect(textOf(findByTestID(mounted.container, 'probe'))).toBe('en|3 of 7');
      expect(changeLanguage).not.toBeNull();

      await act(async () => {
        changeLanguage?.('tr');
      });

      expect(textOf(findByTestID(mounted.container, 'probe'))).toBe('tr|3 / 7');
    } finally {
      mounted.unmount();
    }
  });
});
