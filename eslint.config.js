import tsParser from '@typescript-eslint/parser';
import tsPlugin from '@typescript-eslint/eslint-plugin';
import compat from 'eslint-plugin-compat';

export default [
  // Global ignore patterns
  { ignores: ['dist/**', '**/dist/**', 'tarballs/**', 'node_modules/**', 'scripts/**', 'docs/**', '*.config.js', '*.config.mjs', '**/*.json', '**/*.md'] },
  // JS Config (ESLint 9+ Flat Config)
  {
    files: ['packages/**/*.js'],
    languageOptions: {
      parser: tsParser,
      parserOptions: { ecmaVersion: 'latest', sourceType: 'module', project: './jsconfig.json' },
      globals: {
        // Browser globals
        window: 'readonly',
        document: 'readonly',
        navigator: 'readonly',
        location: 'readonly',
        history: 'readonly',
        HTMLElement: 'readonly',
        HTMLIFrameElement: 'readonly',
        HTMLAudioElement: 'readonly',
        HTMLVideoElement: 'readonly',
        CustomEvent: 'readonly',
        MutationObserver: 'readonly',
        ResizeObserver: 'readonly',
        requestAnimationFrame: 'readonly',
        cancelAnimationFrame: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
        fetch: 'readonly',
        console: 'readonly',
        localStorage: 'readonly',
        sessionStorage: 'readonly',
        alert: 'readonly',
        confirm: 'readonly',
        Blob: 'readonly',
        File: 'readonly',
        URL: 'readonly',
        Event: 'readonly',
        Document: 'readonly',
        Audio: 'readonly',
        HTMLMediaElement: 'readonly',
        MediaMetadata: 'readonly',
        MessageChannel: 'readonly',
        MouseEvent: 'readonly',
        customElements: 'readonly',
        inspect: 'readonly',

        // Node / CommonJS globals
        process: 'readonly',
        module: 'readonly',
        exports: 'readonly',
        require: 'readonly',
        __dirname: 'readonly',
        __filename: 'readonly',
        Buffer: 'readonly',

        // Userscript / Tampermonkey / Violentmonkey globals
        GM_setValue: 'readonly',
        GM_getValue: 'readonly',
        GM_deleteValue: 'readonly',
        GM_listValues: 'readonly',
        GM_addValueChangeListener: 'readonly',
        GM_removeValueChangeListener: 'readonly',
        GM_getResourceText: 'readonly',
        GM_getResourceURL: 'readonly',
        GM_addStyle: 'readonly',
        GM_xmlhttpRequest: 'readonly',
        GM_registerMenuCommand: 'readonly',
        GM_unregisterMenuCommand: 'readonly',
        GM_openInTab: 'readonly',
        GM_setClipboard: 'readonly',
        GM_info: 'readonly',
        GM: 'readonly',
        unsafeWindow: 'readonly',
      },
    },
    plugins: { '@typescript-eslint': tsPlugin, compat },
    settings: {
      browsers: ['chrome >= 84', 'edge >= 84', 'firefox >= 90', 'safari >= 15'],
    },
    rules: {
      'compat/compat': 'warn',
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }],
      'no-console': 'off',
      'no-alert': 'off',
      'no-cond-assign': 'off',
      'no-undef': 'warn',
      'arrow-body-style': ['error', 'as-needed'],

      // Rule tự động convert sang Optional Chaining (?.)
      '@typescript-eslint/prefer-optional-chain': 'warn',
      // Tạm tắt rule prefer-nullish-coalescing (??) theo yêu cầu
      '@typescript-eslint/prefer-nullish-coalescing': 'off',
    },
  },
];
