import figtreeMedium from '../../assets/fonts/Figtree_500Medium.ttf';
import figtreeRegular from '../../assets/fonts/Figtree_400Regular.ttf';
import figtreeSemiBold from '../../assets/fonts/Figtree_600SemiBold.ttf';
import fredokaSemiBold from '../../assets/fonts/Fredoka_600SemiBold.ttf';
import nunitoExtraBold from '../../assets/fonts/Nunito_800ExtraBold.ttf';

/**
 * Font roles of the premium Twilight look.
 *
 * - `display`: titles and buttons. Nunito ExtraBold is rounded like the logo
 *   and, unlike Fredoka, covers every Turkish letter (ğ, ş, İ).
 * - `numeral`: standalone numbers (board clues, level numbers, scores). Fredoka
 *   is the logo's own face; it is used only where no Turkish letter can appear.
 * - `body*`: running text, in Figtree.
 *
 * Each weight is its own family, so styles set `fontFamily` and never
 * `fontWeight` (iOS and Android otherwise fake a bold).
 */
export const fontFamilies = {
  display: 'Nunito-ExtraBold',
  numeral: 'Fredoka-SemiBold',
  body: 'Figtree-Regular',
  bodyMedium: 'Figtree-Medium',
  bodySemiBold: 'Figtree-SemiBold',
} as const;

export const FONT_ASSETS: Readonly<Record<string, number>> = {
  [fontFamilies.display]: nunitoExtraBold,
  [fontFamilies.numeral]: fredokaSemiBold,
  [fontFamilies.body]: figtreeRegular,
  [fontFamilies.bodyMedium]: figtreeMedium,
  [fontFamilies.bodySemiBold]: figtreeSemiBold,
};
