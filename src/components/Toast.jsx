import { useEffect } from 'react'

const DURACION_MS = 5000

// Aviso corto abajo de la pantalla ("Gasto guardado · Deshacer").
// Se va solo a los 5 segundos (o a los `aviso.duracion` ms). Si llega uno
// nuevo, el contador vuelve a empezar.
export default function Toast({ aviso, onCerrar }) {
  useEffect(() => {
    if (!aviso) return
    const timer = setTimeout(onCerrar, aviso.duracion ?? DURACION_MS)
    return () => clearTimeout(timer)
  }, [aviso, onCerrar])

  if (!aviso) return null

  return (
    <div className={`toast ${aviso.error ? 'error' : ''}`} role="status">
      <span>{aviso.mensaje}</span>
      {aviso.accion && (
        <button type="button" className="boton-texto" onClick={aviso.accion.alTocar}>
          {aviso.accion.texto}
        </button>
      )}
    </div>
  )
}
