import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// L'API Symfony tourne sur 127.0.0.1:8000 : le proxy garde le même domaine (cookies de session HttpOnly, pas de CORS).
const API = 'http://127.0.0.1:8000'
const MERCURE = 'http://127.0.0.1:3000' // hub Mercure (notifications)
const SOCKET = 'http://127.0.0.1:3001' // serveur Socket.io (données en direct)

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5174,
    strictPort: true,
    allowedHosts: ['.trycloudflare.com'], // lien de test Cloudflare (tunnel temporaire)
    proxy: {
      '/api': { target: API, changeOrigin: false },
      '/uploads': { target: API, changeOrigin: false },
      '/sitemap.xml': { target: API }, '/robots.txt': { target: API },
      '/.well-known/mercure': { target: MERCURE, changeOrigin: true }, // le hub choisit son site selon l'en-tête Host
      '/socket.io': { target: SOCKET, ws: true, changeOrigin: false },
    },
  },
  // Production : le build est déposé dans backend/public et servi par Symfony (SEO : balises + contenu pré-rendu)
  build: process.env.VERCEL ? { outDir: 'dist' } : { outDir: '../backend/public', emptyOutDir: false },
  preview: { port: 5174, proxy: { '/api': { target: API }, '/uploads': { target: API } } },
})
