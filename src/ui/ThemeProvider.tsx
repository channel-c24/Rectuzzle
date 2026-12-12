import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { useSettings } from '../settings/SettingsProvider';
import { daylightColors, twilightColors, type ThemeColors } from './theme';
import type { ThemeName, ThemePreference } from './themeTypes';

export type { ThemeName, ThemePreference } from './themeTypes';

export interface Theme {
  readonly name: ThemeName;
  readonly colors: ThemeColors;
}

export const THEMES: Readonly<Record<ThemeName, Theme>> = {
  dark: { name: 'dark', colors: twilightColors },
  light: { name: 'light', colors: daylightColors },
};

const ThemeContext = createContext<Theme>(THEMES.dark);

/** `null` follows the device appearance; anything but "light" there is dark. */
export function resolveThemeName(
  preference: ThemePreference | null,
  systemScheme: string | null | undefined,
): ThemeName {
  if (preference !== null) {
    return preference;
  }
  return systemScheme === 'light' ? 'light' : 'dark';
}

interface ThemeProviderProps {
  readonly children: ReactNode;
  /** Forces a theme (tests); otherwise read from settings and the device. */
  readonly name?: ThemeName;
}

/** Applies the player's theme preference from settings. */
export function ThemeProvider({ children, name }: ThemeProviderProps) {
  const { settings } = useSettings();
  const systemScheme = useColorScheme();
  const resolved = name ?? resolveThemeName(settings.theme, systemScheme);

  return <ThemeContext.Provider value={THEMES[resolved]}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}

export function useThemeColors(): ThemeColors {
  return useContext(ThemeContext).colors;
}

const styleCache = new WeakMap<object, Map<ThemeColors, unknown>>();

/**
 * Builds (once per theme) and returns a style sheet from a module-level
 * factory: `const createStyles = (c: ThemeColors) => StyleSheet.create({...})`.
 */
export function useThemedStyles<T>(factory: (colors: ThemeColors) => T): T {
  const colors = useThemeColors();
  return useMemo(() => {
    let perTheme = styleCache.get(factory);
    if (perTheme === undefined) {
      perTheme = new Map();
      styleCache.set(factory, perTheme);
    }
    if (!perTheme.has(colors)) {
      perTheme.set(colors, factory(colors));
    }
    return perTheme.get(colors) as T;
  }, [colors, factory]);
}
