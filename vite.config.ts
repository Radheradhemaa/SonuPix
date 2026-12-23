import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig, type UserConfig } from 'vite';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig((): UserConfig => {
  return {
    plugins: [tailwindcss(), react()],
    worker: {
      format: 'es',
    },
    build: {
      sourcemap: false,
      chunkSizeWarningLimit: 5000,
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (!id.includes('node_modules')) return undefined;
            if (
              id.includes('/react/') ||
              id.includes('/react-dom/') ||
              id.includes('/react-router-dom/') ||
              id.includes('/react-router/') ||
              id.includes('/react-helmet-async/')
            ) {
              return 'react-vendor';
            }
            if (id.includes('/lucide-react/')) {
              return 'lucide-vendor';
            }
            if (
              id.includes('/pdf-lib/') ||
              id.includes('/@pdfsmaller/pdf-decrypt/') ||
              id.includes('/@pdfsmaller/pdf-encrypt/')
            ) {
              return 'pdf-lib-vendor';
            }
            if (id.includes('/pdfjs-dist/')) {
              return 'pdfjs-vendor';
            }
            return undefined;
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
        html2canvas: 'html2canvas-pro',
      },
    },
    optimizeDeps: {
      entries: ['index.html', 'src/entry.tsx'],
      exclude: ['onnxruntime-web'],
    },
    server: {
      allowedHosts: true,
      watch: {
        ignored: ['**/models_cache/**', '**/test-results/**', '**/dist/**'],
      },
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
    },
    preview: {
      host: true,
      allowedHosts: true,
    },
  };
});
