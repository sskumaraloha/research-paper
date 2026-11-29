// ESLint flat config (Step 2.1). Rules from CLAUDE.md F1, F6, F7.
import js from '@eslint/js';
import eslintConfigPrettier from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['**/node_modules/**', '**/dist/**', '**/coverage/**', 'docs/**', 'backend/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: { allowDefaultProject: ['eslint.config.js'] },
        tsconfigRootDir: import.meta.dirname,
      },
      globals: { ...globals.es2022 },
    },
    rules: {
      // F1: no "any" unless a justifying eslint-disable comment explains why.
      '@typescript-eslint/no-explicit-any': 'error',
      // F7: no raw console - use the redacting logger (Step: bus/logger).
      'no-console': 'error',
      // F6: no dynamic code.
      'no-eval': 'error',
      'no-new-func': 'error',
      'no-implied-eval': 'error',
      eqeqeq: ['error', 'always'],
      // DATA_DESIGN 4.3: chrome.storage.sync is never used.
      'no-restricted-properties': [
        'error',
        {
          object: 'storage',
          property: 'sync',
          message: 'chrome.storage.sync is forbidden (DATA_DESIGN 4.3).',
        },
      ],
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
  {
    files: ['**/*.js'],
    ...tseslint.configs.disableTypeChecked,
  },
  eslintConfigPrettier,
);
