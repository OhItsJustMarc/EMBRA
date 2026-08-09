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
        name: 'Critical Facilities Lab',
        short_name: 'Facilities Lab',
        description: 'Offline critical-facilities operations training application.',
        theme_color: '#0c1b2a',
        background_color: '#0c1b2a',
        display: 'standalone',
        icons: [
          {
            src: 'icons/app-icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
          {
            src: 'icons/app-icon-maskable.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        cleanupOutdatedCaches: true,
        clientsClaim: true,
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
