import { resolve } from 'node:path';

import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vite';

const applicationRoot = resolve(__dirname);

export default defineConfig({
  root: applicationRoot,
  publicDir: resolve(applicationRoot, 'public'),
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'EMBRA',
        short_name: 'EMBRA',
        description: 'Offline critical-facilities operations training application.',
        theme_color: '#0c1b2a',
        background_color: '#0c1b2a',
        display: 'standalone',
        icons: [
          { src: 'embra-tile-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'embra-tile-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          {
            src: 'embra-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        globIgnores: ['assets/brand/emma-*.png'],
        globPatterns: ['**/*.{css,html,ico,js,json,png,svg,webmanifest}'],
        navigateFallback: '/index.html',
        skipWaiting: true,
      },
    }),
  ],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  build: {
    emptyOutDir: true,
    outDir: resolve(applicationRoot, 'dist'),
    sourcemap: false,
  },
});
