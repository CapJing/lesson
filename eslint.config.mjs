import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['dist/**', 'release/**', '.next/**', 'next-env.d.ts', 'node_modules/**', 'coverage/**', 'db/**', 'plans/**', 'docs/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.ts'],
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.browser,
      },
    },
    rules: {
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/consistent-type-imports': ['error', { prefer: 'type-imports' }],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },
  {
    files: ['src/core/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'electron',
                'mysql2',
                'mysql2/*',
                'fs',
                'node:fs',
                'path',
                'node:path',
                'child_process',
                'node:child_process',
                '**/infra/**',
                '**/main/**',
                '**/renderer/**',
                '**/app/**',
              ],
              message: '领域层 core 必须保持纯净：禁止依赖 Electron、Node IO、数据库或外层模块。',
            },
          ],
        },
      ],
    },
  },
);
