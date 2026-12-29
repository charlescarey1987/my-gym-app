import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // GitHub Pages serves the app from /<repo-name>/. The deploy workflow sets
  // BASE_PATH for us; on your own computer it stays '/'.
  base: process.env.BASE_PATH ?? '/',
  plugins: [
    VitePWA({
      // A new version is downloaded in the background; src/update-banner.ts then
      // shows an "Update" banner so the person chooses when to switch to it.
      registerType: 'prompt',
      // Also keep the heading font on the device, so it works offline.
      workbox: { globPatterns: ['**/*.{js,css,html,woff2}'] },
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: "Carey's Gym Buddy",
        short_name: 'Gym Buddy',
        description: 'Track your cardio and weights progress.',
        start_url: '.',
        scope: '.',
        display: 'standalone', // opens like a normal app, without browser bars
        theme_color: '#0e1322',
        background_color: '#0e1322',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
