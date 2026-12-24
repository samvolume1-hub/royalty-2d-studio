import { defineConfig, loadEnv } from 'vite';
import { resolve } from 'node:path';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const target = env.AI_WORKER_URL;
  return {
    server: target ? { proxy: { '/api': { target, changeOrigin: true, secure: true } } } : undefined,
    build: {
      rollupOptions: {
        input: {
          studio: resolve(process.cwd(), 'index.html'),
          characterForge: resolve(process.cwd(), 'standalone.html'),
        },
      },
    },
  };
});
