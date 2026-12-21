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
  // Bilingual page (GitHub Pages, docs/privacy). The Settings screen adds
  // `#tr` or `#en` so it opens at the player's language.
  privacyPolicyUrl: 'https://channel-c24.github.io/Rectuzzle/privacy/',
  feedbackUrl: 'mailto:rectuzzle@gmail.com',
};

/**
 * The privacy policy URL that opens at the given language's section. The page
 * holds both languages, with `#en` and `#tr` anchors.
 */
export function localizedPrivacyPolicyUrl(
  url: string | null,
  language: 'en' | 'tr',
): string | null {
  if (url === null) {
    return null;
  }
  return url.includes('#') ? url : `${url}#${language}`;
}
