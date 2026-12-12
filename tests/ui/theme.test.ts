import * as React from 'react';

import { I18nProvider } from '../../src/i18n';
import { ThemeSelector } from '../../src/ui/components/ThemeSelector';
import { Surface } from '../../src/ui/components/Surface';
import { ThemeProvider, THEMES, resolveThemeName } from '../../src/ui/ThemeProvider';
import { daylightColors, twilightColors } from '../../src/ui/theme';
import {
  findByTestID,
  findNodes,
  press,
  renderTree,
  styleOf,
  textOf,
} from '../support/testRenderer';

describe('resolveThemeName', () => {
  it('uses a manual preference regardless of the device', () => {
    expect(resolveThemeName('light', 'dark')).toBe('light');
    expect(resolveThemeName('dark', 'light')).toBe('dark');
  });

  it('follows the device when the preference is System', () => {
    expect(resolveThemeName(null, 'light')).toBe('light');
    expect(resolveThemeName(null, 'dark')).toBe('dark');
    expect(resolveThemeName(null, null)).toBe('dark');
    expect(resolveThemeName(null, undefined)).toBe('dark');
  });
});

describe('theme palettes', () => {
  it('give the light theme every color role the dark theme has', () => {
    expect(Object.keys(daylightColors).sort()).toEqual(Object.keys(twilightColors).sort());
    expect(THEMES.dark.colors).toBe(twilightColors);
    expect(THEMES.light.colors).toBe(daylightColors);
  });
});

describe('ThemeProvider', () => {
  it('restyles components with the light palette', async () => {
    const render = (name: 'dark' | 'light') =>
      renderTree(
        React.createElement(ThemeProvider, {
          name,
          children: React.createElement(Surface, { testID: 'surface', children: null }),
        }),
      );

    const dark = await render('dark');
    const light = await render('light');
    try {
      expect(styleOf(findByTestID(dark.container, 'surface')).backgroundColor).toBe(
        twilightColors.surface,
      );
      expect(styleOf(findByTestID(light.container, 'surface')).backgroundColor).toBe(
        daylightColors.surface,
      );
    } finally {
      dark.unmount();
      light.unmount();
    }
  });
});

describe('ThemeSelector', () => {
  it('offers System, Dark and Light in Turkish and reports the choice', async () => {
    const onChange = jest.fn();
    const mounted = await renderTree(
      React.createElement(I18nProvider, {
        language: 'tr',
        children: React.createElement(ThemeSelector, { value: 'dark', onChange }),
      }),
    );

    try {
      const radios = findNodes(
        mounted.container,
        (node) => node.props.accessibilityRole === 'radio',
      );
      expect(radios.map(textOf)).toEqual(['Sistem', 'Koyu', 'Aydınlık']);
      expect(radios.map((node) => (node.props.accessibilityState as { checked: boolean }).checked)).toEqual([
        false,
        true,
        false,
      ]);
      await press(findByTestID(mounted.container, 'settings-theme-light'));
      expect(onChange).toHaveBeenCalledWith('light');
    } finally {
      mounted.unmount();
    }
  });
});
