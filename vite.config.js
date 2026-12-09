import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Configuración de Vite: la herramienta que levanta el servidor de desarrollo
// y arma la versión final de la app (carpeta dist/).
export default defineConfig({
  plugins: [
    react(),

    // VitePWA convierte la web en una app instalable. Genera dos cosas:
    // 1) el manifest: nombre, ícono y colores que ve el celular al instalarla.
    // 2) el service worker: guarda los archivos de la app en caché para que
    //    abra rápido y aun con mala conexión.
    VitePWA({
      // Cuando subimos una versión nueva, el service worker se actualiza solo.
      registerType: 'autoUpdate',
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
