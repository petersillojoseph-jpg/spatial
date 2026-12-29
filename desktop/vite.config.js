import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { cpSync } from 'node:fs'
export default defineConfig({
  base: './',
  css: { postcss: { plugins: [] } },
  plugins: [
    react(),
    {
      name: 'local-hand-tracking',
      closeBundle() {
        cpSync('node_modules/@mediapipe/tasks-vision/wasm', 'dist/wasm', { recursive: true })
      },
    },
  ],
})
