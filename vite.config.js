import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: './',
  // Windows may lock editor settings and test output during a write.
  server: { watch: { ignored: ['**/.codex/**', '**/.agents/**', '**/.playwright-mcp/**', '**/outputs/**'] } },
  build: {
    rollupOptions: {
      input: { main: 'index.html', fourthBell: 'a2.html' },
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/pixi.js')) return 'vendor-pixi'
          if (id.includes('node_modules/react')) return 'vendor-react'
        },
      },
    },
  },
})
