/**
 * Central configuration for external application links.
 *
 * Destinations intentionally start unset so the UI never renders a placeholder
 * or invented support address. Set a real URL here when one is available; a
 * `mailto:` URL is also valid for feedback.
 */
export const EXTERNAL_LINKS: {
  privacyPolicyUrl: string | null;
  feedbackUrl: string | null;
} = {
  privacyPolicyUrl: null,
  feedbackUrl: null,
};
