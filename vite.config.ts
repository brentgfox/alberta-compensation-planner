import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [
    {
      name: 'local-only-design-fonts',
      enforce: 'pre',
      transform(code, id) {
        if (id.replaceAll('\\', '/').split('?')[0].endsWith('/@abgov/web-components/index.css')) {
          // Keep the official tokens without third-party font requests or licensed font redistribution.
          return code.replace(/@import\s*["']https?:[^;]+;/g, '').replace(/@font-face\s*\{[^}]*\}/g, '');
        }
      },
    },
    react(),
  ],
  test: { include: ['src/**/*.test.ts'] },
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
});
