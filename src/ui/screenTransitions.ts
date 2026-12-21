/**
 * Screen entrance timings shared by `App.tsx` and the transition tests.
 * Keeping them here makes the first-launch and return behavior explicit
 * without adding an animation framework.
 */
export const MODE_FIRST_INTRO_MS = 220;
export const MODE_RETURN_INTRO_MS = 140;
export const MODE_FIRST_START_SCALE = 0.98;
export const LEVEL_INTRO_MS = 200;
/**
 * Settings and Stats: the screen fades in with the same subtle scale as the
 * first menu entrance, then its sections cascade in like the menu cards and
 * level tiles do.
 */
export const LIST_SCREEN_START_SCALE = MODE_FIRST_START_SCALE;
export const LIST_SECTION_STAGGER_MS = 45;
export const LIST_SECTION_FADE_MS = 180;
export const LIST_SECTION_MAX_DELAY_MS = 180;

export interface ScreenIntroTiming {
  readonly durationMs: number;
  readonly initialScale: number;
}

/**
 * The first visit gets the full fade + subtle scale. Later visits fade in
 * quickly without scale, so returning from Level Select does not replay the
 * launch entrance.
 */
export function modeIntroTiming(visitCount: number): ScreenIntroTiming {
  return visitCount <= 0
    ? { durationMs: MODE_FIRST_INTRO_MS, initialScale: MODE_FIRST_START_SCALE }
    : { durationMs: MODE_RETURN_INTRO_MS, initialScale: 1 };
}
