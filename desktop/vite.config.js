import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { cpSync, existsSync } from 'node:fs'
// The same config builds from spatial/desktop and the separate ADA checkout.
// A standalone source copy without the simulator retains the regular HUD.
const workspace = ['../prototype/threejs', 'spatial/prototype/threejs'].find((root) =>
  existsSync(root + '/src/space.js'),
)
export default defineConfig({
  define: { __WORKSPACE__: JSON.stringify(Boolean(workspace)) },
  base: './',
  css: { postcss: { plugins: [] } },
  plugins: [
    react(),
    {
      name: 'local-hand-tracking',
      closeBundle() {
        if (workspace) {
          for (const part of ['index.html', 'src', 'shaders', 'assets', 'animations', 'environments']) {
            cpSync(workspace + '/' + part, 'dist/room/' + part, { recursive: true })
          }
        }
        cpSync('node_modules/@mediapipe/tasks-vision/wasm', 'dist/wasm', { recursive: true })
      },
    },
  ],
})
