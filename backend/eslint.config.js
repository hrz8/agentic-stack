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
      'curly': ['error', 'all'],
      'no-new': 'off',
      'no-console': ['error', { allow: ['info', 'warn', 'error'] }],
      'semi': ['error', 'always'],
      '@typescript-eslint/consistent-type-definitions': 'off',
      'antfu/if-newline': 'off',
      'node/prefer-global/process': 'off',
      'style/brace-style': ['error', '1tbs', { allowSingleLine: true }],
    },
    ignores: [
      '**/*.md',
    ],
  },
);
