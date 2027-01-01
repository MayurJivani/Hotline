import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwind()],
  // the server sends font-src 'self', so no font may be inlined as a data: URI
  build: { assetsInlineLimit: 0 },
  server: { host: true, port: 5194, proxy: { '/socket.io': { target: 'http://localhost:4561', ws: true }, '/auth/club': 'http://localhost:4561' } },
  test: { testTimeout: 30_000, include: ['shared/**/*.test.ts', 'server/**/*.test.ts'] },
});
