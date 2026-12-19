import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const isProduction = mode === 'production';
  return {
    esbuild: {
      drop: isProduction ? ['console', 'debugger'] : [],
    },
    server: {
      port: 3000,
      host: '0.0.0.0',
      proxy: {
        '/api': {
          target: 'http://localhost:5000',
          changeOrigin: true,
          secure: false,
        },
        '/socket.io': {
          target: 'http://localhost:5000',
          changeOrigin: true,
          secure: false,
          ws: true,
        },
        '/uploads': {
          target: 'http://localhost:5000',
          changeOrigin: true,
          secure: false,
        },
      },
    },

    plugins: [react()],

    // ─── Fix: CJS/ESM interop for mixed-module libraries (recharts, react-leaflet…)
    // Without this, Rollup replaces require('react') with named imports but leaves
    // bare `React.createContext(...)` calls unrewritten → ReferenceError at runtime.
    build: {
      commonjsOptions: {
        transformMixedEsModules: true,
      },
      rollupOptions: {
        output: {
          // Only the React core gets a named chunk: every page needs it and it
          // changes rarely, so browsers keep it cached across deploys.
          //
          // Everything else is deliberately left to Rollup, which places each
          // library with the code that imports it. A previous catch-all
          // (`return 'vendor'` for all of node_modules) forced libraries that
          // are only ever imported lazily — heic2any (~1.3 MB, admin photo
          // upload), recharts and its redux/decimal deps (admin dashboard),
          // dompurify (blog posts) — into one 1.7 MB chunk that every visitor
          // downloaded on the first page view.
          manualChunks(id) {
            if (/[\\/]node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom|@remix-run[\\/]router)[\\/]/.test(id)) {
              return 'vendor-react';
            }
          }
        }
      }
    },

    // ─── Fix: Pre-bundle React with esbuild so the module is available as a proper
    // ESM singleton before any vendor chunk that references it is evaluated.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react/jsx-runtime'],
    },

    resolve: {
      // ─── Fix: Guarantee one single React instance across ALL chunks.
      // Prevents duplicate React copies when deep dependencies resolve their own.
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
  };
});
