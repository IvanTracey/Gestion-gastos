// La versión de la app: cuál se está usando y si hay una más nueva.
//
// Cómo se actualiza una app instalada: el service worker (un programa chico que
// corre en el navegador, aparte de la página) guarda los archivos de la app en
// el celular, y por eso abre rápido y sin conexión. Cuando publicamos una
// versión nueva, la baja por detrás y la deja ESPERANDO: la pantalla abierta
// sigue con la vieja. Se cambia a la nueva cuando el usuario toca "Actualizar"
// o cuando cierra la app del todo y la vuelve a abrir.

import { registerSW } from 'virtual:pwa-register'

export const VERSION_APP = __VERSION_APP__

// Al volver a la app se busca si hay una versión nueva, como mucho cada 5 minutos.
const ESPERA_ENTRE_BUSQUEDAS_MS = 5 * 60 * 1000

let hayNueva = false
let actualizar = () => {}
const oyentes = new Set()

export function vigilarVersion() {
  actualizar = registerSW({
    onNeedRefresh() {
      hayNueva = true
      oyentes.forEach((avisar) => avisar())
    },
    onRegisteredSW(_url, registro) {
      if (!registro) return
      let ultima = Date.now() // al abrir ya busca sola
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible' || !navigator.onLine) return
        if (Date.now() - ultima < ESPERA_ENTRE_BUSQUEDAS_MS) return
        ultima = Date.now()
        // Si falla (sin señal), se vuelve a intentar la próxima vez.
        registro.update().catch(() => {})
      })
    },
  })
}

// Para useSyncExternalStore: así un componente de React se entera del cambio.
export function escucharVersion(avisar) {
  oyentes.add(avisar)
  return () => oyentes.delete(avisar)
}
export const hayVersionNueva = () => hayNueva

// Activa la versión nueva y recarga la app.
export const actualizarApp = () => actualizar(true)
