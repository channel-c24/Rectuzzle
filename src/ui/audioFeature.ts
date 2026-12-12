/**
 * Central audio feature switch for the current release.
 *
 * Sound effects are on (2026-12-12). Set `enabled` to `false` to ship a build
 * with every sound and the Settings sound row removed, without other changes.
 *
 * The switch is deliberately a single mutable object so tests can exercise both
 * the disabled release path and the preserved enabled implementation.
 * Production code must never write to it.
 */
export const AUDIO_FEATURE = {
  enabled: true,
};
