import type { TextStyle, ViewStyle } from 'react-native';

import { fontFamilies } from './fonts';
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
  background: '#0F151F',
  backgroundTop: '#192233',
  surface: '#192130',
  surfaceRaised: '#222D40',
  surfaceSunken: '#131A26',
  surfaceHighlight: 'rgba(255, 255, 255, 0.07)',
  surfaceEdge: 'rgba(0, 0, 0, 0.32)',
  borderSubtle: '#273245',
  borderStrong: '#3B4C6A',
  text: '#F5F1FA',
  textSecondary: '#B2BBCB',
  textTertiary: '#8B96A9',
  textOnAccent: '#1A1024',
  primary: '#FFB26B',
  primaryPressed: '#F09A52',
  primaryEdge: '#C9773A',
  primaryHighlight: '#FFE2C4',
  success: '#43C998',
  error: '#F2707E',
  warning: '#F2C94C',
  info: '#8FB8FF',
  gold: '#F5BE3D',
  goldEdge: '#9A6510',
  starEmpty: 'rgba(255, 255, 255, 0.16)',
  boardFrame: '#273245',
  boardBackground: '#090E17',
  emptyCell: '#172030',
  wellShade: '#0B111B',
  clueCell: '#33445F',
  clueRing: '#4D648B',
  cellBorder: '#273245',
  clueTextOnCell: '#FFF7E8',
  clueTextOnFill: '#1A1024',
  previewBorder: '#FFB26B',
  previewFill: 'rgba(255, 178, 107, 0.24)',
  successFill: 'rgba(67, 201, 152, 0.16)',
  errorFill: 'rgba(242, 112, 126, 0.16)',
  modalBackdrop: 'rgba(5, 8, 16, 0.72)',
  shadow: '#000000',
} as const;

/** Shape shared by every theme palette (dark Twilight and light Daylight). */
export type ThemeColors = { readonly [K in keyof typeof twilightColors]: string };

/**
 * Daylight palette: the light counterpart of Twilight. Same roles, same warm
 * orange accent (slightly deeper so it stays readable on white), lavender
 * neutrals instead of near-black ones.
 */
export const daylightColors: ThemeColors = {
  background: '#F4F0F9',
  backgroundTop: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceRaised: '#F1ECF8',
  surfaceSunken: '#ECE6F5',
  surfaceHighlight: 'rgba(255, 255, 255, 0.9)',
  surfaceEdge: '#DDD3EC',
  borderSubtle: '#E0D8EC',
  borderStrong: '#C4B8DA',
  text: '#1E1833',
  textSecondary: '#514770',
  textTertiary: '#6F6589',
  textOnAccent: '#1A1024',
  primary: '#F28C3C',
  primaryPressed: '#DE7628',
  primaryEdge: '#B65E1E',
  primaryHighlight: '#FFC08A',
  success: '#17A36B',
  error: '#D6455A',
  warning: '#C2900A',
  info: '#3A78DE',
  gold: '#F2B532',
  goldEdge: '#A8700F',
  starEmpty: 'rgba(30, 24, 51, 0.14)',
  boardFrame: '#D2C6E4',
  boardBackground: '#DCD2EA',
  emptyCell: '#F9F6FD',
  wellShade: '#CDC1E0',
  clueCell: '#E8DFF6',
  clueRing: '#C2B1E0',
  cellBorder: '#D2C6E4',
  clueTextOnCell: '#1E1833',
  clueTextOnFill: '#1A1024',
  previewBorder: '#DE7628',
  previewFill: 'rgba(242, 140, 60, 0.22)',
  successFill: 'rgba(23, 163, 107, 0.14)',
  errorFill: 'rgba(214, 69, 90, 0.12)',
  modalBackdrop: 'rgba(30, 24, 51, 0.45)',
  shadow: '#4A3A78',
};

/**
 * Approved rectangle colors for the Twilight direction.
 *
 * These values are promoted into the live `rectPalette` in `src/palette.ts`
 * with the same order and indices, so color assignment remains stable.
 */
export const twilightRectPalette = [
  '#4AA8F0',
  '#9B7BF0',
  '#F59152',
  '#43C998',
  '#EE8FC6',
  '#EDBE3E',
  '#3F7BEA',
  '#E8606F',
  '#2FC0AE',
  '#AED65A',
  '#D46CF0',
  '#CDB894',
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

/**
 * Corner-radius scale. Different elements get different radii on purpose:
 * small tiles are tight, controls are medium, cards and sheets are soft.
 */
export const radii = {
  sm: scaled(8),
  md: scaled(14),
  lg: scaled(18),
  xl: scaled(22),
  sheet: scaled(30),
  pill: 999,
} as const;

/** Reusable typography roles that can be spread into React Native Text styles. */
export const typography = {
  display: { fontSize: scaled(30), lineHeight: scaled(38), fontFamily: fontFamilies.display, letterSpacing: scaled(-0.2) },
  title: { fontSize: scaled(27), lineHeight: scaled(34), fontFamily: fontFamilies.display },
  heading: { fontSize: scaled(20), lineHeight: scaled(26), fontFamily: fontFamilies.display },
  body: { fontSize: scaled(16), lineHeight: scaled(23), fontFamily: fontFamilies.body },
  bodyStrong: { fontSize: scaled(16), lineHeight: scaled(23), fontFamily: fontFamilies.bodySemiBold },
  label: { fontSize: scaled(13), lineHeight: scaled(17), fontFamily: fontFamilies.bodySemiBold },
  caption: { fontSize: scaled(13), lineHeight: scaled(17), fontFamily: fontFamilies.bodyMedium },
  button: { fontSize: scaled(17), lineHeight: scaled(22), fontFamily: fontFamilies.display },
  stat: {
    fontSize: scaled(22),
    lineHeight: scaled(28),
    fontFamily: fontFamilies.numeral,
    fontVariant: ['tabular-nums'],
  },
  hero: {
    fontSize: scaled(44),
    lineHeight: scaled(52),
    fontFamily: fontFamilies.numeral,
    fontVariant: ['tabular-nums'],
  },
} satisfies Record<string, TextStyle>;

/**
 * Elevation presets. Spread one into a style and set `shadowColor` from the
 * theme's `shadow` token, so the light theme gets a soft violet shadow.
 */
export const shadows = {
  card: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.28,
    shadowRadius: 18,
    elevation: 5,
  },
  modal: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -12 },
    shadowOpacity: 0.4,
    shadowRadius: 28,
    elevation: 12,
  },
  board: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.4,
    shadowRadius: 22,
    elevation: 8,
  },
} satisfies Record<string, ViewStyle>;
