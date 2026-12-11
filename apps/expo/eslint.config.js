// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
  },
  {
    // The gluestack pattern screens drive animations through react-native-reanimated
    // SharedValues (sv.value = withTiming(...)), which are designed to be mutated.
    // The React-compiler rule from eslint-plugin-react-hooks does not know that
    // idiom and flags every mutation, so it is off for these vendored screens.
    files: ['src/components/patterns/**/*.tsx'],
    rules: {
      'react-hooks/immutability': 'off',
    },
  },
]);
