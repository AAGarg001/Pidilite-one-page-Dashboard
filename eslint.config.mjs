import js from '@eslint/js'
import tseslint from 'typescript-eslint'

export default [
  { ignores: ['dist/**', 'artifacts/**'] },
  { ...js.configs.recommended, files: ['backend/**/*.mjs', 'api/**/*.js'], languageOptions: {
    globals: { process: 'readonly', console: 'readonly', Buffer: 'readonly' },
  } },
  ...tseslint.configs.recommended,
]
