import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Where the dev server forwards API calls. Override if the API runs elsewhere.
const API = process.env.API_URL ?? 'http://localhost:3000';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      // Consume the shared protocol package from source: no build step, instant HMR.
      '@liveboard/shared': fileURLToPath(
        new URL('../../packages/shared/src/index.ts', import.meta.url),
      ),
    },
  },
  server: {
    port: 5173,
    // The client only ever talks to its own origin, in dev and behind nginx alike.
    proxy: {
      '/api': API,
      '/socket.io': { target: API, ws: true },
    },
  },
});
