import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Tek site: ana sayfa (/), Okey ve 101 (/okey/), Tavla (/tavla/), yönetim paneli (/yonetim/).
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: { main: 'index.html', okey: 'okey/index.html', tavla: 'tavla/index.html', yonetim: 'yonetim/index.html' },
    },
  },
  test: { exclude: ['**/node_modules/**', '**/dist/**'] },
})
