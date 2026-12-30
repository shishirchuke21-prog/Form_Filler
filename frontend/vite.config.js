import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Any request starting with /api is forwarded to Django.
    // So React can call fetch("/api/fill/") without knowing Django's address.
    proxy: {
      '/api': 'http://127.0.0.1:8000',
    },
  },
})
