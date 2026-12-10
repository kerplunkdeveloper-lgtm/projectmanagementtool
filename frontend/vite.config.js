import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  // Dev only: expose on LAN so a phone can open http://<PC-IP>:5173 (QR testing),
  // and forward /api to the backend because the phone cannot reach "localhost".
  server: {
    host: true,
    proxy: {
      '/api': { target: 'http://localhost:5001', changeOrigin: true },
    },
  },
})