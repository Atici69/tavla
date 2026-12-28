import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Tek site: ana sayfa (/), Okey ve 101 (/okey/), Tavla (/tavla/), yönetim paneli (/yonetim/).
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: { main: 'index.html', okey: 'okey/index.html', tavla: 'tavla/index.html', yonetim: 'yonetim/index.html', oyunlar: 'oyunlar/index.html', profil: 'profil/index.html' },
    },
  },
  test: {
    exclude: ['**/node_modules/**', '**/dist/**'],
    setupFiles: ['./test/setup-locale.ts'],
    // Sunucu sınıflarını Node'da test etmek için Cloudflare modülü yerine küçük bir taklit.
    alias: { 'cloudflare:workers': new URL('./test/cloudflare-workers-stub.ts', import.meta.url).pathname },
  },
})
