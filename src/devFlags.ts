/**
 * Build-time switches for the developer's own test builds.
 *
 * Expo inlines EXPO_PUBLIC_* variables when the app is bundled. Put
 * `EXPO_PUBLIC_UNLOCK_ALL_LEVELS=1` in a git-ignored `.env.local` on the build
 * machine to open every Classic level. Store builds made by EAS never see that
 * file, so players keep the normal unlock order.
 */
export const UNLOCK_ALL_LEVELS = process.env.EXPO_PUBLIC_UNLOCK_ALL_LEVELS === '1';
