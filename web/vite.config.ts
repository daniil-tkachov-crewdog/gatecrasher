import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // One .env at the repo root for every workspace.
  envDir: '..',
  // Dev: the Fastify server (npm run dev -w server) serves /api on :3000.
  server: { proxy: { '/api': 'http://localhost:3000' } },
});
