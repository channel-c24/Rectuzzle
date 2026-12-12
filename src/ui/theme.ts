import type { TextStyle, ViewStyle } from 'react-native';

import { scaled } from './tabletScale';

export { rectPalette } from '../palette';

/**
 * Live palette for the current screens.
 *
 * Kept byte-for-byte compatible during the incremental Twilight migration.
 * New designs should read from `twilightColors` instead of changing these
 * values, so existing screens keep rendering exactly as they do today.
 */
export const colors = {
  background: '#0f172a',
  boardBackground: '#020617',
  clueCell: '#334155',
  emptyCell: '#0b1220',
  cellBorder: '#1e293b',
  pending: '#fbbf24',
  text: '#e2e8f0',
  subtitle: '#94a3b8',
  error: '#f87171',
  success: '#4ade80',
  info: '#94a3b8',
  button: '#1e293b',
  buttonDisabled: '#131c2e',
  buttonText: '#e2e8f0',
};

/**
 * Twilight Tabletop palette.
 *
 * Additive namespace for the approved visual direction. It deliberately lives
 * beside `colors` rather than replacing overlapping names, so this foundation
 * phase does not change any current screen.
 */
export const twilightColors = {
  background: '#141024',
  backgroundTop: '#1B1533',
  surface: '#241E3B',
  surfaceRaised: '#2E2749',
  surfaceSunken: '#1A1530',
  borderSubtle: '#3A3157',
  borderStrong: '#4B4070',
  text: '#F4F1FA',
  textSecondary: '#B9B2CE',
  textTertiary: '#8C84A6',
  textOnAccent: '#1A1024',
  primary: '#FFB26B',
  primaryPressed: '#F09A52',
  success: '#58DFA6',
  error: '#F2707E',
  warning: '#F2C94C',
  info: '#8FB8FF',
  boardFrame: '#2B2347',
  boardBackground: '#0E0A1C',
  emptyCell: '#1E1836',
  clueCell: '#4A3D6E',
  cellBorder: '#3B3159',
  clueTextOnCell: '#FFF7E8',
  clueTextOnFill: '#1A1024',
  previewBorder: '#FFE3A3',
  previewFill: 'rgba(255, 209, 102, 0.20)',
  successFill: 'rgba(88, 223, 166, 0.16)',
  errorFill: 'rgba(242, 112, 126, 0.16)',
  modalBackdrop: 'rgba(11, 8, 20, 0.78)',
} as const;

/** Shape shared by every theme palette (dark Twilight and light Daylight). */
export type ThemeColors = { readonly [K in keyof typeof twilightColors]: string };

/**
 * Daylight palette: the light counterpart of Twilight. Same roles, same warm
 * orange accent (slightly deeper so it stays readable on white), lavender
 * neutrals instead of near-black ones.
 */
export const daylightColors: ThemeColors = {
  background: '#F5F1FB',
  backgroundTop: '#FBF9FE',
  surface: '#FFFFFF',
  surfaceRaised: '#EEE8F7',
  surfaceSunken: '#ECE6F5',
  borderSubtle: '#DCD3EA',
  borderStrong: '#BCB0D2',
  text: '#1E1833',
  textSecondary: '#514770',
  textTertiary: '#776D92',
  textOnAccent: '#1A1024',
  primary: '#F28C3C',
  primaryPressed: '#DE7628',
  success: '#17A36B',
  error: '#D6455A',
  warning: '#C2900A',
  info: '#3A78DE',
  boardFrame: '#E2D9EF',
  boardBackground: '#D3C8E5',
  emptyCell: '#FFFFFF',
  clueCell: '#E3DAF2',
  cellBorder: '#D3C8E5',
  clueTextOnCell: '#1E1833',
  clueTextOnFill: '#1A1024',
  previewBorder: '#DE7628',
  previewFill: 'rgba(242, 140, 60, 0.24)',
  successFill: 'rgba(23, 163, 107, 0.14)',
  errorFill: 'rgba(214, 69, 90, 0.12)',
  modalBackdrop: 'rgba(30, 24, 51, 0.45)',
};

/**
 * Approved rectangle colors for the Twilight direction.
 *
 * These values are promoted into the live `rectPalette` in `src/palette.ts`
 * with the same order and indices, so color assignment remains stable.
 */
export const twilightRectPalette = [
  '#5BC0FF',
  '#A78BFA',
  '#FF9E5E',
  '#58DFA6',
  '#F7A6D8',
  '#F2C94C',
  '#4C8DFF',
  '#F2707E',
  '#3FD6C4',
  '#C4E76A',
  '#E57BFF',
  '#D9C7AE',
] as const;

/** Approved spacing scale, in React Native logical pixels. */
export const spacing = {
  xs: scaled(4),
  sm: scaled(8),
  md: scaled(12),
  lg: scaled(16),
  xl: scaled(20),
  xxl: scaled(24),
  xxxl: scaled(32),
} as const;

/** Approved corner-radius scale. */
export const radii = {
  sm: scaled(8),
  md: scaled(12),
  lg: scaled(16),
  xl: scaled(20),
  pill: 999,
} as const;

/** Reusable typography roles that can be spread into React Native Text styles. */
export const typography = {
  display: { fontSize: scaled(30), lineHeight: scaled(36), fontWeight: '800', letterSpacing: scaled(-0.3) },
  title: { fontSize: scaled(26), lineHeight: scaled(32), fontWeight: '800' },
  heading: { fontSize: scaled(20), lineHeight: scaled(26), fontWeight: '800' },
  body: { fontSize: scaled(15), lineHeight: scaled(22), fontWeight: '400' },
  label: {
    fontSize: scaled(12),
    lineHeight: scaled(16),
    fontWeight: '700',
    letterSpacing: scaled(1.2),
    textTransform: 'uppercase',
  },
  caption: { fontSize: scaled(12), lineHeight: scaled(16), fontWeight: '500' },
  button: { fontSize: scaled(16), lineHeight: scaled(20), fontWeight: '700' },
  stat: {
    fontSize: scaled(24),
    lineHeight: scaled(28),
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  hero: {
    fontSize: scaled(44),
    lineHeight: scaled(48),
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
} satisfies Record<string, TextStyle>;

/** Reusable elevation presets. They are not applied in this phase. */
export const shadows = {
  card: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.24,
    shadowRadius: 12,
    elevation: 4,
  },
  modal: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.32,
    shadowRadius: 24,
    elevation: 10,
  },
  board: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 16,
    elevation: 6,
  },
} satisfies Record<string, ViewStyle>;
