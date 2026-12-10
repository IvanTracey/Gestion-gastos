import { useState } from 'react'
import { NOMBRE_MAX } from '../services/opciones.js'

// Campo en línea para crear una opción nueva (categoría o subcategoría) sin
// salir del formulario. `onCrear(nombre)` hace el trabajo; si tira un error
// (nombre vacío, demasiado largo), lo mostramos acá mismo.
export default function CrearOpcion({ placeholder, onCrear, onCancelar }) {
  const [nombre, setNombre] = useState('')
  const [error, setError] = useState('')

  function crear() {
    try {
      onCrear(nombre)
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="crear-opcion">
      <div className="crear-opcion-fila">
        <input
          autoFocus
          value={nombre}
          maxLength={NOMBRE_MAX}
          placeholder={placeholder}
          aria-label={placeholder}
          onChange={(e) => setNombre(e.target.value)}
          onKeyDown={(e) => {
            // Enter crea la opción en vez de guardar todo el formulario.
            if (e.key === 'Enter') {
              e.preventDefault()
              crear()
            }
            if (e.key === 'Escape') {
              e.stopPropagation() // que Escape no cierre el panel entero
              onCancelar()
            }
          }}
        />
        <button type="button" className="boton-chico" onClick={crear}>
          Agregar
        </button>
        <button type="button" className="boton-texto" onClick={onCancelar}>
          Cancelar
        </button>
      </div>
      {error && <p className="error chico">{error}</p>}
    </div>
  )
}
