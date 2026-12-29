import { execSync } from 'node:child_process'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// "29/12/26 · 14fde8e": el día en que se armó esta versión y el commit del que
// salió. Se ve al pie de Ajustes, para saber qué versión se está usando.
function versionDeLaApp() {
  const dia = new Date().toLocaleDateString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    timeZone: 'America/Argentina/Buenos_Aires',
  })
  try {
    return `${dia} · ${execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim()}`
  } catch {
    return dia // sin git (por ejemplo, el código bajado como .zip)
  }
}

// Configuración de Vite: la herramienta que levanta el servidor de desarrollo
// y arma la versión final de la app (carpeta dist/).
export default defineConfig({
  // Vite reemplaza __VERSION_APP__ por este texto al armar la app.
  define: { __VERSION_APP__: JSON.stringify(versionDeLaApp()) },

  plugins: [
    react(),

    // VitePWA convierte la web en una app instalable. Genera dos cosas:
    // 1) el manifest: nombre, ícono y colores que ve el celular al instalarla.
    // 2) el service worker: guarda los archivos de la app en caché para que
    //    abra rápido y aun con mala conexión.
    VitePWA({
      // 'prompt': la versión nueva se baja por detrás y espera. La app muestra
      // "Hay una versión nueva · Actualizar" (ver src/services/version.js) y no
      // se recarga sola, así nadie pierde lo que está cargando.
      registerType: 'prompt',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Gestión de gastos',
        short_name: 'Gastos',
        description: 'Registrá tus gastos e ingresos y sabé si llegás a fin de mes.',
        lang: 'es-AR',
        start_url: '/',
        display: 'standalone', // pantalla completa, sin barra del navegador
        orientation: 'portrait',
        background_color: '#0f1a17',
        theme_color: '#0f1a17',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          // "maskable": versión sin bordes redondeados que Android recorta
          // con la forma que usa cada celular (círculo, gota, etc.).
          { src: '/icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],

  // Vitest (tests). Por defecto corre solo los de src/: los de tests/ necesitan
  // los emuladores y se corren aparte con `npm run test:reglas`.
  test: {
    dir: 'src',
  },
})
