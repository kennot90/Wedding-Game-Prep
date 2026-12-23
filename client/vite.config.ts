import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { fileURLToPath } from 'node:url'

const SERVER = `http://localhost:${process.env.SERVER_PORT ?? 3001}`

export default defineConfig(({ mode }) => ({
  // Only the rehearsal is bundled for file:// and GitHub Pages. Keep the normal Docker entry unchanged.
  ...(mode === 'pages'
    ? {
        publicDir: false,
        resolve: {
          alias: [
            { find: /^\.\/App$/, replacement: fileURLToPath(new URL('./src/demo/DemoApp.tsx', import.meta.url)) },
          ],
        },
      }
    : {}),
  plugins: [react(), mode === 'pages' && viteSingleFile()],
  server: {
    host: true,
    port: Number(process.env.CLIENT_PORT ?? 5173),
    proxy: {
      '/api': SERVER,
      '/media': SERVER,
      '/socket.io': { target: SERVER, ws: true },
    },
  },
}))
