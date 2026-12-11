import * as React from 'react';
import { act } from 'react';

import { I18nProvider, type AppLanguage } from '../../src/i18n';
import { LanguageSelector } from '../../src/ui/components/LanguageSelector';
import {
  findByTestID,
  findNodes,
  press,
  renderTree,
  styleOf,
  textOf,
} from '../support/testRenderer';
import type { AppLanguage as Language } from '../../src/i18n';

function renderSelector(
  value: Language | null,
  onChange = jest.fn(),
  options: { language?: AppLanguage; disabled?: boolean } = {},
) {
  return renderTree(
    React.createElement(I18nProvider, {
      language: options.language ?? 'en',
      children: React.createElement(LanguageSelector, {
        value,
        onChange,
        disabled: options.disabled,
      }),
    }),
  );
}

function radioNodes(root: Parameters<typeof findNodes>[0]) {
  return findNodes(root, (node) => node.props.accessibilityRole === 'radio');
}

describe('LanguageSelector', () => {
  it('renders exactly three options in the required order', async () => {
    const mounted = await renderSelector(null);

    try {
      expect(radioNodes(mounted.container).map(textOf)).toEqual([
        'System',
        'English',
        'Türkçe',
      ]);
      expect(findByTestID(mounted.container, 'settings-language-selector').props)
        .toBeTruthy();
    } finally {
      mounted.unmount();
    }
  });

  it('keeps the same three labels under Turkish', async () => {
    const mounted = await renderSelector(null, jest.fn(), { language: 'tr' });

    try {
      // Instruction A: System stays literally "System" in both languages.
      expect(radioNodes(mounted.container).map(textOf)).toEqual([
        'System',
        'English',
        'Türkçe',
      ]);
    } finally {
      mounted.unmount();
    }
  });

  it('maps the options to null, en, and tr', async () => {
    const onChange = jest.fn();
    const mounted = await renderSelector(null, onChange);

    try {
      await press(findByTestID(mounted.container, 'settings-language-system'));
      await press(findByTestID(mounted.container, 'settings-language-en'));
      await press(findByTestID(mounted.container, 'settings-language-tr'));

      expect(onChange.mock.calls).toEqual([[null], ['en'], ['tr']]);
    } finally {
      mounted.unmount();
    }
  });

  it('exposes the selected option and disabled state to accessibility', async () => {
    const mounted = await renderSelector('tr', jest.fn(), { disabled: true });

    try {
      const [system, english, turkish] = radioNodes(mounted.container);
      expect(system!.props.accessibilityState).toEqual({ checked: false, disabled: true });
      expect(english!.props.accessibilityState).toEqual({ checked: false, disabled: true });
      expect(turkish!.props.accessibilityState).toEqual({ checked: true, disabled: true });
    } finally {
      mounted.unmount();
    }
  });

  it('treats null as the System selection', async () => {
    const mounted = await renderSelector(null);

    try {
      const [system] = radioNodes(mounted.container);
      expect(system!.props.accessibilityState).toEqual({ checked: true, disabled: false });
    } finally {
      mounted.unmount();
    }
  });

  it('avoids fixed-width options so longer labels fit narrow screens', async () => {
    const mounted = await renderSelector('tr');

    try {
      for (const option of radioNodes(mounted.container)) {
        const style = styleOf(option);
        expect(style.width).toBeUndefined();
        expect(style.flexGrow).toBe(1);
        expect(style.flexShrink).toBe(1);
      }
    } finally {
      mounted.unmount();
    }
  });

  it('sizes option labels down instead of clipping them', async () => {
    const mounted = await renderSelector('tr');

    try {
      const labels = findNodes(
        mounted.container,
        (node) => node.type === 'Text' && textOf(node) === 'Türkçe',
      );
      expect(labels).toHaveLength(1);
      expect(labels[0]!.props.numberOfLines).toBe(1);
      expect(labels[0]!.props.adjustsFontSizeToFit).toBe(true);
    } finally {
      mounted.unmount();
    }
  });
});
