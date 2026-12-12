import { useState } from 'react'
import { elegibles } from '../services/opciones.js'
import { CATEGORIAS_SUGERIDAS } from '../services/sugeridos.js'
import { Bloque, Chip } from './Opciones.jsx'

// Chips de las categorías sugeridas para marcar o desmarcar.
// La usan "¿En qué gastás?" (primer ingreso) y "Revisar sugeridas" (Ajustes).
// "Otros" no aparece: está siempre. `onConfirmar(marcadas)` recibe un Set de ids.
export default function ElegirSugeridas({ iniciales, onConfirmar, textoBoton, ocupado = false, error = '' }) {
  const [marcadas, setMarcadas] = useState(() => new Set(iniciales))
  const lista = elegibles(CATEGORIAS_SUGERIDAS)

  function alternar(id) {
    setMarcadas((actuales) => {
      const nuevas = new Set(actuales)
      if (nuevas.has(id)) nuevas.delete(id)
      else nuevas.add(id)
      return nuevas
    })
  }

  const grupo = (tipo, titulo) => (
    <Bloque titulo={titulo}>
      <div className="chips">
        {lista
          .filter((s) => s.datos.tipo === tipo)
          .map((s) => (
            <Chip key={s.id} color={s.datos.color} activo={marcadas.has(s.id)} onClick={() => alternar(s.id)}>
              {s.datos.nombre}
            </Chip>
          ))}
      </div>
    </Bloque>
  )

  return (
    <div className="form-carga">
      {grupo('gasto', 'Gastos')}
      {grupo('ingreso', 'Ingresos')}
      <p className="campo-ayuda">
        “Otros” y “Otros ingresos” están siempre, para lo que no entre en ninguna. Después podés crear las tuyas.
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="button" className="boton-primario" disabled={ocupado} onClick={() => onConfirmar(marcadas)}>
        {ocupado ? 'Guardando…' : textoBoton}
      </button>
    </div>
  )
}
