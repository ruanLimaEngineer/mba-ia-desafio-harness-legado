// Gates G2 (lint), G5 (env fora de config/) e G11 (console.log). Lido por scripts/gates.mjs.
import js from '@eslint/js'
import tseslint from 'typescript-eslint'

const G5_API = [
  {
    selector: "MemberExpression[object.name='process'][property.name='env']",
    message: 'G5: process.env só pode aparecer em api/src/config/',
  },
  {
    selector: "MemberExpression[object.name='process'][computed=true][property.value='env']",
    message: 'G5: process.env só pode aparecer em api/src/config/',
  },
  {
    selector: "MemberExpression[object.object.name='globalThis'][object.property.name='process'][property.name='env']",
    message: 'G5: process.env só pode aparecer em api/src/config/',
  },
  {
    selector: "VariableDeclarator[init.name='process'] > ObjectPattern > Property[key.name='env']",
    message: 'G5: process.env só pode aparecer em api/src/config/',
  },
]

const G5_WEB = [
  {
    selector: "MemberExpression[object.type='MetaProperty'][property.name='env']",
    message: 'G5: import.meta.env só pode aparecer em web/src/config/',
  },
  {
    selector: "MemberExpression[object.type='MetaProperty'][computed=true][property.value='env']",
    message: 'G5: import.meta.env só pode aparecer em web/src/config/',
  },
  {
    selector: "VariableDeclarator[init.type='MetaProperty'] > ObjectPattern > Property[key.name='env']",
    message: 'G5: import.meta.env só pode aparecer em web/src/config/',
  },
  {
    // const m = import.meta  (guardar import.meta numa variável esconde o .env)
    selector: "VariableDeclarator[init.type='MetaProperty']",
    message: 'G5: import.meta.env só pode aparecer em web/src/config/ (não guarde import.meta numa variável)',
  },
]

export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/dist/**', '**/coverage/**'] },
  {
    files: ['api/**/*.{ts,mts}', 'web/**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    // Comentários eslint-disable não têm efeito: nada de esconder violação.
    linterOptions: { noInlineConfig: true },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { args: 'after-used', argsIgnorePattern: '^_', caughtErrors: 'all' }],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-expect-error': true, 'ts-ignore': true, 'ts-nocheck': true, 'ts-check': false },
      ],
    },
  },
  {
    files: ['api/src/**/*.ts'],
    rules: {
      'no-restricted-syntax': ['error', ...G5_API],
      'no-console': ['error', { allow: ['info', 'warn', 'error'] }],
    },
  },
  {
    files: ['web/src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': ['error', ...G5_WEB],
      'no-console': ['error', { allow: ['info', 'warn', 'error'] }],
    },
  },
  {
    // Única exceção da G5: as pastas de configuração.
    files: ['api/src/config/**/*.ts', 'web/src/config/**/*.ts'],
    rules: { 'no-restricted-syntax': 'off' },
  },
)
