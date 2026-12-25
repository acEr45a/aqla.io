import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import path from 'path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react':   ['react', 'react-dom', 'react-router-dom'],
          'vendor-supabase': ['@supabase/supabase-js'],
          'vendor-ui':      ['framer-motion', 'lucide-react', '@tanstack/react-query'],
          // Let Rollup follow the lazy scene imports. Grouping Three, Fiber
          // and postprocessing here also pulled shared app helpers into
          // that chunk, forcing text-only routes to preload the 3D engine.
        },
      },
    },
  },
});


