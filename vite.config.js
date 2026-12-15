import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/pixi.js')) return 'vendor-pixi'
          if (id.includes('node_modules/react')) return 'vendor-react'
        },
      },
    },
  },
})
