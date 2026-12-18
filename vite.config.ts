import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Spotify rejects "localhost" redirect URIs, so dev and preview both run on the
// loopback IP. strictPort keeps the URL in step with the one registered there.
const loopback = { host: '127.0.0.1', port: 5173, strictPort: true }

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: loopback,
  preview: loopback,
  // Butterchurn and its presets are large, but only load with the visualizer.
  build: { chunkSizeWarningLimit: 900 },
  test: {
    environment: 'jsdom',
    environmentOptions: { jsdom: { url: 'http://127.0.0.1:5173/' } },
    setupFiles: ['src/test/setup.ts'],
    restoreMocks: true,
    coverage: {
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/test/**', 'src/**/*.d.ts', 'src/main.tsx'],
    },
  },
})
