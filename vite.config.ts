import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Ambiente de deploy (proteção fail-closed, ver src/lib/environmentGuard.ts).
 * - Vercel: VERCEL_ENV (production | preview | development).
 * - Hostinger: workflow .github/workflows/deploy.yml em push na main (GitHub Actions).
 * - Build manual de produção: UMBULAB_DEPLOY_ENV=production npm run build.
 * - Qualquer outro caso (npm run dev, build local, testes): não-produção.
 * Nunca usa NODE_ENV/MODE: um build de Preview também corre em modo "production".
 */
function resolveDeployEnvironment(command: 'build' | 'serve'): string {
  const explicit = process.env.UMBULAB_DEPLOY_ENV;
  if (explicit === 'production' || explicit === 'preview' || explicit === 'development') return explicit;
  const vercelEnv = process.env.VERCEL_ENV;
  if (vercelEnv === 'production' || vercelEnv === 'preview' || vercelEnv === 'development') return vercelEnv;
  if (process.env.GITHUB_ACTIONS === 'true' && process.env.GITHUB_REF === 'refs/heads/main') return 'production';
  return command === 'serve' ? 'development' : 'local';
}

// https://vitejs.dev/config/
export default defineConfig(({ command }) => ({
  define: {
    __UMBULAB_DEPLOY_ENV__: JSON.stringify(resolveDeployEnvironment(command)),
  },
  plugins: [react()],
  base: '/',
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
  build: {
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        entryFileNames: `assets/[name]-[hash]-${Date.now()}.js`,
        chunkFileNames: `assets/[name]-[hash]-${Date.now()}.js`,
        assetFileNames: `assets/[name]-[hash]-${Date.now()}.[ext]`,
      },
    },
  },
}));
