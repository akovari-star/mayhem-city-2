import globals from 'globals'
import js from '@eslint/js'
export default [
  { ignores: ['dist/**', 'node_modules/**'] },
  js.configs.recommended,
  { files: ['src/**/*.js'], languageOptions: { globals: globals.browser } },
  {
    files: ['scripts/**/*.mjs', 'test/**/*.mjs', '*.js'],
    languageOptions: {
      globals: { ...globals.node, ...globals.browser, game: 'readonly', runSim: 'readonly' },
    },
  },
]
