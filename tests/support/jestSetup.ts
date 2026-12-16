// Bundled fonts load asynchronously on a device. Tests render the app as if
// they were already loaded, so screens appear at once and no animation starts
// late, after a test file has finished.
jest.mock('expo-font', () => ({
  ...jest.requireActual('expo-font'),
  useFonts: () => [true, null],
}));
