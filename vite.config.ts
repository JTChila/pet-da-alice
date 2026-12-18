import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  define: {
    __APP_BUILD__: JSON.stringify(Number(process.env.GITHUB_RUN_NUMBER ?? 0)),
  },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
});
