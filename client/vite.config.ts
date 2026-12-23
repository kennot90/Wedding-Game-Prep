import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const SERVER = `http://localhost:${process.env.SERVER_PORT ?? 3001}`

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: Number(process.env.CLIENT_PORT ?? 5173),
    proxy: {
      '/api': SERVER,
      '/media': SERVER,
      '/socket.io': { target: SERVER, ws: true },
    },
  },
})
