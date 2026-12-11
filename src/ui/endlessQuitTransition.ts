import type { EndlessEndReason } from '../state/endlessRun';
import type { ScreenIntroTiming } from './screenTransitions';

/**
 * Scoped timing for the Quit Run result entrance. It keeps the Mode Select
 * return structure (opacity-only screen fade plus staggered body reveal) but
 * runs slightly longer so the result settles more smoothly. Mode Select and
 * Level Select keep their shared constants unchanged.
 */
export const QUIT_RESULT_INTRO_MS = 175;
export const QUIT_RESULT_CONTENT_STAGGER_MS = 50;
export const QUIT_RESULT_CONTENT_FADE_MS = 200;
export const QUIT_RESULT_CONTENT_MAX_DELAY_MS = 50;

/**
 * The body reveal finishes at max delay plus fade, which is the true end of
 * the entrance when it outlasts the screen fade.
 */
export const QUIT_RESULT_TOTAL_MS = Math.max(
  QUIT_RESULT_INTRO_MS,
  QUIT_RESULT_CONTENT_MAX_DELAY_MS + QUIT_RESULT_CONTENT_FADE_MS,
);

/**
 * The Quit Run result enters with the same opacity-only screen fade as the
 * Mode Select return, using the scoped result timing. Timeout results keep
 * their existing instant appearance.
 */
export function quitResultIntroTiming(
  endReason: EndlessEndReason | null,
): ScreenIntroTiming | null {
  return endReason === 'quit'
    ? { durationMs: QUIT_RESULT_INTRO_MS, initialScale: 1 }
    : null;
}
