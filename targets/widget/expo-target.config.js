/**
 * Rectuzzle Home Screen and Lock Screen widgets (iOS). Built by the
 * @bacons/apple-targets config plugin during `npx expo prebuild`.
 * The app writes the widget's data into the shared App Group
 * (src/widget/widgetStorage.ts); the widget only reads it.
 *
 * @type {import('@bacons/apple-targets/app.plugin').ConfigFunction}
 */
module.exports = (config) => ({
  type: 'widget',
  name: 'RectuzzleWidget',
  displayName: 'Rectuzzle',
  icon: '../../assets/icon.png',
  // containerBackground and the Lock Screen families need iOS 17.
  deploymentTarget: '17.0',
  frameworks: ['SwiftUI', 'WidgetKit'],
  colors: {
    $accent: { color: '#F28C3C', darkColor: '#FFB26B' },
    $widgetBackground: { color: '#FFFFFF', darkColor: '#0F151F' },
  },
  entitlements: {
    'com.apple.security.application-groups':
      config.ios.entitlements['com.apple.security.application-groups'],
  },
});
