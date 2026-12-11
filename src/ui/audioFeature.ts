/**
 * Central audio feature switch for the current release.
 *
 * The first release ships with audio disabled. The sound system itself is
 * preserved: flip `enabled` to `true` to restore the existing players, assets,
 * mappings, settings, and lifecycle without rebuilding anything.
 *
 * The switch is deliberately a single mutable object so tests can exercise both
 * the disabled release path and the preserved enabled implementation.
 * Production code must never write to it.
 */
export const AUDIO_FEATURE = {
  enabled: false,
};
