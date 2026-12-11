// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
  },
  {
    // These rules come from the React Compiler lint set. The app does not
    // enable the React Compiler, and the rules flag standard React Native
    // idioms used throughout the code (`useRef(new Animated.Value(0)).current`,
    // keeping the latest callback in a ref). Re-enable them if the compiler is
    // turned on in app.json.
    rules: {
      'react-hooks/refs': 'off',
      'react-hooks/set-state-in-effect': 'off',
      'react-hooks/preserve-manual-memoization': 'off',
      'react-hooks/immutability': 'off',
      'react-hooks/globals': 'off',
    },
  },
  {
    // Jest hoists jest.mock() above imports and test files load mocked modules
    // with require(), so these ordering/import rules do not apply to tests.
    files: ['tests/**', '__mocks__/**'],
    rules: {
      'import/first': 'off',
      '@typescript-eslint/no-require-imports': 'off',
      'react/no-children-prop': 'off',
    },
  },
]);
