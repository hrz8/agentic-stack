import antfu from '@antfu/eslint-config';

export default antfu(
  {
    type: 'app',
    typescript: true,
    stylistic: {
      semi: true,
      indent: 2,
      quotes: 'single',
      braceStyle: '1tbs',
      arrowParens: true,
      quoteProps: 'as-needed',
      commaDangle: 'always-multiline',
    },
    rules: {
      'style/brace-style': ['error', '1tbs', { allowSingleLine: true }],
      'curly': ['error', 'all'],
      'antfu/if-newline': 'off',
      'no-new': 'off',
      'node/prefer-global/process': 'off',
      '@typescript-eslint/consistent-type-definitions': 'off',
      'no-console': ['error', { allow: ['info', 'warn', 'error'] }],
      'semi': ['error', 'always'],
    },
    ignores: [
      '**/*.md',
    ],
  },
);
