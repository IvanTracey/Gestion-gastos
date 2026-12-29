import { useState, useSyncExternalStore } from 'react'
import { actualizarApp, escucharVersion, hayVersionNueva } from '../services/version.js'

// "Hay una versión nueva · Actualizar". Queda fija hasta que se toca: no es un
// aviso flotante porque esos se van a los 5 segundos y es fácil perdérselos.
export default function AvisoVersion() {
  const hay = useSyncExternalStore(escucharVersion, hayVersionNueva)
  const [actualizando, setActualizando] = useState(false)
  if (!hay) return null

  return (
    <div className="aviso-version" role="status">
      <div className="aviso-version-fila">
        <span>Hay una versión nueva</span>
        <button
          type="button"
          className="boton-chico"
          disabled={actualizando}
          onClick={() => {
            setActualizando(true)
            actualizarApp()
          }}
        >
          {actualizando ? 'Actualizando…' : 'Actualizar'}
        </button>
      </div>
    </div>
  )
}
