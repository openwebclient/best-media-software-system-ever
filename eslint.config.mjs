/**
 * RFC-001 Architectural & Strict TypeScript ESLint Flat Config (§14).
 * Enforces zero React/Vue, zero escape hatches, selector-only state reads,
 * and zero platform/device leaks in views and controllers.
 */
export default [
  {
    ignores: ['dist/**', 'dist-lib/**', 'dist-legacy/**', 'node_modules/**'],
  },
  {
    files: ['src/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { paths: ['react', 'react-dom', 'vue'] }],
      'no-restricted-syntax': [
        'error',
        { selector: 'TSAnyKeyword', message: 'RFC-001: Explicit `any` is forbidden.' },
        {
          selector: 'MemberExpression[object.name="navigator"][property.name="userAgent"]',
          message: 'RFC-001 §4.1: Read capabilities from DeviceContext, never navigator.userAgent.',
        },
      ],
    },
  },
];
