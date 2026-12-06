import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// A porta vem do WEB_PORT (definida por scripts/up.sh, uma por cópia do repositório).
export default defineConfig({
  plugins: [react()],
  server: {
    port: Number(process.env.WEB_PORT || 5173),
    strictPort: true,
  },
})
