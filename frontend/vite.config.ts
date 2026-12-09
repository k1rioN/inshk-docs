import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// API Django живёт на :8000; в dev проксируем, чтобы cookie сессии и CSRF работали same-origin.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, './src') },
  },
  server: {
    port: 5173,
    // API_PROXY — другой адрес бэкенда, например стенд в Docker: API_PROXY=http://localhost:8080
    proxy: {
      '/api': process.env.API_PROXY ?? 'http://127.0.0.1:8000',
      '/admin': process.env.API_PROXY ?? 'http://127.0.0.1:8000',
    },
  },
})
