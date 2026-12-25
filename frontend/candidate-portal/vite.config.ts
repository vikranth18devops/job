import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  base: process.env.VITE_BASE_PATH || '/',
  resolve: {
    alias: {
      '@hiresphere/shared-ui': path.resolve(__dirname, '../shared-ui/src'),
    },
  },
  server: { port: 5173, host: true },
});
