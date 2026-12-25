import js from '@eslint/js'
import globals from 'globals'
import react from 'eslint-plugin-react'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'android', 'node_modules', 'MAG_documentation', 'WAG_documentation', 'FGI_documentation', 'public/*', '!public/offline-worker.js', 'exports']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    rules: {
      // A leading underscore marks a value that is deliberately discarded (rest destructuring, interface arguments).
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    files: [
      '**/*.tsx',
      'src/components/**/*.ts',
      'src/context/**/*.ts',
      'src/utils/use*.ts',
      'src/utils/expandedStore.ts',
      'src/utils/pwaInstall.ts',
    ],
    extends: [
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    plugins: { react },
    settings: { react: { version: '19.2' } },
    rules: {
      // A component declared inside another component remounts on every render.
      'react/no-unstable-nested-components': ['error', { allowAsProps: true }],
      // Hooks and small helpers live next to the components that use them (same layout as kakcal).
      'react-refresh/only-export-components': 'off',
    },
  },
  // Layer boundaries (AGENTS.md > Hard invariants). Flat config replaces a rule per file, so overlapping scopes repeat their patterns.
  {
    files: ['src/types/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          group: ['**/components/**', '**/context/**', '**/storage/**', '**/utils/**', '**/engine/**', '**/data/**', 'react', 'react-dom', '@capacitor/**'],
          message: 'src/types must stay dependency-free: no UI, state, storage, utils, engine, data, React or Capacitor imports.',
        }],
      }],
    },
  },
  {
    files: ['src/engine/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          group: ['**/components/**', '**/context/**', '**/storage/**', '**/data/**', 'react', 'react-dom', '@capacitor/**'],
          message: 'src/engine is pure domain logic: no UI, state, storage, data, React or Capacitor imports.',
        }],
      }],
    },
  },
  {
    files: ['src/utils/**/*.{ts,tsx}', 'src/storage/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          // `context/appStorage` (pure settings normalizers) stays importable.
          group: ['**/components/**', '**/context/AppContext*', '**/context/FocusContext*', '**/context/CoachWidgetsContext*', '**/context/CoachMusicContext*', '**/context/CoachGroupModeContext*', '**/context/actions*'],
          message: 'utils and storage must not import components, React contexts or actions.',
        }],
      }],
    },
  },
  {
    files: ['src/components/**/*.{ts,tsx}'],
    ignores: ['src/components/{training,routines,plan,competition,stats}/**'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          group: ['**/storage/idb', '**/storage/idb.*'],
          message: 'Components reach storage through AppContext, repository.ts, uiState.ts or audioStore.ts, never raw IndexedDB.',
        }],
      }],
    },
  },
  {
    files: ['src/components/{training,routines,plan,competition,stats}/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          { group: ['**/storage/idb', '**/storage/idb.*'], message: 'Components reach storage through AppContext, repository.ts, uiState.ts or audioStore.ts, never raw IndexedDB.' },
          { group: ['**/coach/**', '**/context/Coach*'], message: 'Gymnast-only views must not import Coach Mode code (src/components/prep is shared and excluded).' },
        ],
      }],
    },
  },
  {
    files: ['scripts/**/*.mjs', 'eslint.config.js'],
    extends: [js.configs.recommended],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
  {
    files: ['public/offline-worker.js'],
    extends: [js.configs.recommended],
    languageOptions: { globals: globals.serviceworker },
  },
])
