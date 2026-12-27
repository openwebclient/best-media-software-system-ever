import { fileURLToPath } from 'node:url';
import { buildOnceSpaVitePlugin } from '@build-once-spa/vite';

/**
 * Optional Vite build configuration strictly delegating runtime base-path
 * resolution and head bootstrap injection to `@build-once-spa/vite`.
 */
export default {
  build: {
    rollupOptions: {
      input: fileURLToPath(new URL('./src/main.ts', import.meta.url)),
    },
  },
  plugins: [buildOnceSpaVitePlugin()],
};
