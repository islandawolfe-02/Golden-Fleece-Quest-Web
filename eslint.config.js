import js from '@eslint/js';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

// Limits are named so the "why" sits next to the number (plan section 1.3).
const MAX_LINES_PER_FILE = 150; // short files are easier to explain live
const MAX_LINES_PER_FUNCTION = 40; // one job per function
const MAX_COMPLEXITY = 8; // few branches per function

const styleRules = {
  '@typescript-eslint/no-explicit-any': 'error',
  '@typescript-eslint/no-non-null-assertion': 'error',
  'no-magic-numbers': ['error', { ignore: [0, 1, -1], ignoreArrayIndexes: true }],
  curly: ['error', 'all'],
  'no-nested-ternary': 'error',
  complexity: ['error', MAX_COMPLEXITY],
  'max-lines-per-function': ['error', MAX_LINES_PER_FUNCTION],
  'max-lines': ['error', MAX_LINES_PER_FILE],
  'no-eval': 'error',
  'no-implied-eval': 'error',
  'no-new-func': 'error',
  'no-console': 'error',
  eqeqeq: 'error',
  'react-hooks/rules-of-hooks': 'error',
  'react-hooks/exhaustive-deps': 'error',
  'no-restricted-syntax': [
    'error',
    {
      selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
      message: 'dangerouslySetInnerHTML is banned: render server text as React text.',
    },
  ],
};

export default tseslint.config(
  // tests/probes hold files that MUST fail; scripts/run-tests.sh lints them on purpose.
  { ignores: ['dist/', 'coverage/', 'node_modules/', 'browser-checks/', 'tests/probes/'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  jsxA11y.flatConfigs.recommended,
  {
    files: ['**/*.ts', '**/*.tsx'],
    plugins: { 'react-hooks': reactHooks },
    rules: styleRules,
  },
  {
    // Tests use literal expected values and long arrange blocks, so these two rules are relaxed.
    files: ['tests/**'],
    ignores: ['tests/probes/**'], // probes keep every rule on
    rules: { 'no-magic-numbers': 'off', 'max-lines-per-function': 'off' },
  },
  {
    // The config file itself holds the named limits above.
    files: ['eslint.config.js'],
    rules: { 'no-magic-numbers': 'off' },
  },
);
