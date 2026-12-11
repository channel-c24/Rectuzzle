import { Dimensions, Platform } from 'react-native';

/** Phones are designed around this logical width. */
export const PHONE_DESIGN_WIDTH = 430;
/** Shortest side, in points/dp, from which a non-iOS device counts as a tablet. */
export const TABLET_MIN_SHORT_SIDE = 600;
/** Upper bound so very large tablets do not get cartoonishly large text. */
export const MAX_TABLET_SCALE = 1.5;

/**
 * How much to enlarge the phone layout on a tablet. Phones always get 1, so
 * their layout is unchanged; tablets scale with their shortest side, capped.
 */
export function tabletScaleFor(width: number, height: number, isTablet: boolean): number {
  if (!isTablet || !Number.isFinite(width) || !Number.isFinite(height)) {
    return 1;
  }
  const shortSide = Math.min(width, height);
  return Math.min(MAX_TABLET_SCALE, Math.max(1, shortSide / PHONE_DESIGN_WIDTH));
}

function detectTablet(width: number, height: number): boolean {
  if (Platform.OS === 'ios') {
    return Platform.isPad === true;
  }
  return Math.min(width, height) >= TABLET_MIN_SHORT_SIDE;
}

const initialWindow = Dimensions.get('window');

/**
 * Fixed for the app's lifetime: the app is portrait-only and full screen on
 * iPad, so the device class does not change while it runs.
 */
export const uiScale = tabletScaleFor(
  initialWindow.width,
  initialWindow.height,
  detectTablet(initialWindow.width, initialWindow.height),
);

/** Scales a phone-layout size for the current device (identity on phones). */
export function scaled(value: number): number {
  return uiScale === 1 ? value : Math.round(value * uiScale * 2) / 2;
}
