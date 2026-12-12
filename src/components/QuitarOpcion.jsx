import { useState } from 'react'
import { textoAlQuitar } from '../services/opciones.js'

// Botón "Quitar" para categorías, subcategorías y medios de pago.
// 1. Al tocarlo, cuenta cuántos movimientos lo usan (`contar()`, en el servidor).
// 2. Explica qué va a pasar: si nunca se usó se borra; si se usó, se archiva.
// 3. Pide confirmación y llama a `onQuitar(usos)`.
// `que` = { nombre: 'la categoría', femenino: true }, para armar los textos.
export default function QuitarOpcion({ texto, que, contar, onQuitar }) {
  const [estado, setEstado] = useState('inicial') // 'inicial' | 'contando' | 'confirmar'
  const [usos, setUsos] = useState(0)
  const [error, setError] = useState('')

  async function revisar() {
    setError('')
    setEstado('contando')
    try {
      setUsos(await contar())
      setEstado('confirmar')
    } catch (e) {
      console.error(e)
      setError(`Necesitás conexión para revisar si ${que.femenino ? 'la' : 'lo'} usaste.`)
      setEstado('inicial')
    }
  }

  if (estado === 'confirmar') {
    return (
      <div className="detalle-confirmar" role="alert">
        <p>{textoAlQuitar(usos, que)}</p>
        <div className="grilla-2">
          <button type="button" className="boton-secundario" onClick={() => setEstado('inicial')}>
            Cancelar
          </button>
          <button type="button" className="boton-peligro" onClick={() => onQuitar(usos)}>
            {usos > 0 ? 'Sí, archivar' : 'Sí, borrar'}
          </button>
        </div>
      </div>
    )
  }

  return (
    <>
      <button type="button" className="boton-secundario peligro" onClick={revisar} disabled={estado === 'contando'}>
        {estado === 'contando' ? 'Revisando…' : texto}
      </button>
      {error && <p className="error chico">{error}</p>}
    </>
  )
}
