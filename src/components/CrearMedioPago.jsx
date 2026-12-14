import { useState } from 'react'
import { fechaDesdeInput } from '../services/formato.js'
import { NOMBRE_MAX, NOMBRES_TIPO_MEDIO } from '../services/opciones.js'
import FechasResumen, { AYUDA_FECHAS } from './FechasResumen.jsx'
import { Chip } from './Opciones.jsx'

// Mini formulario para agregar un medio de pago desde la carga.
// El tipo decide cómo cuenta para el saldo, por eso se elige de una lista fija.
// `permitirCredito` es false en los ingresos (la plata no entra a una tarjeta).
export default function CrearMedioPago({ onCrear, onCancelar, permitirCredito }) {
  const [nombre, setNombre] = useState('')
  const [tipo, setTipo] = useState('cuenta')
  // Tarjetas: fechas del próximo resumen, o "Lo cargo después".
  const [fechas, setFechas] = useState({ cierre: '', vto: '' })
  const [despues, setDespues] = useState(false)
  const [error, setError] = useState('')

  const tipos = permitirCredito ? ['efectivo', 'cuenta', 'credito'] : ['efectivo', 'cuenta']

  function crear() {
    try {
      let proximoResumen = null
      if (tipo === 'credito' && !despues) {
        if (!fechas.cierre || !fechas.vto) {
          throw new Error('Completá las dos fechas o tocá “Lo cargo después”.')
        }
        proximoResumen = { cierre: fechaDesdeInput(fechas.cierre), vto: fechaDesdeInput(fechas.vto) }
      }
      onCrear({ nombre, tipo, proximoResumen })
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="crear-opcion">
      <input
        autoFocus
        value={nombre}
        maxLength={NOMBRE_MAX}
        placeholder="Nombre (ej.: Banco Nación, Visa)"
        aria-label="Nombre del medio de pago"
        onChange={(e) => setNombre(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
      />

      <div className="chips" role="group" aria-label="Tipo de medio de pago">
        {tipos.map((t) => (
          <Chip key={t} activo={tipo === t} onClick={() => setTipo(t)}>
            {NOMBRES_TIPO_MEDIO[t]}
          </Chip>
        ))}
      </div>
      <p className="campo-ayuda">
        {tipo === 'credito'
          ? 'Las compras con crédito no bajan tu saldo hasta que pagás el resumen.'
          : tipo === 'cuenta'
            ? 'Débito, transferencias y billeteras virtuales.'
            : 'Billetes y monedas.'}
      </p>

      {tipo === 'credito' &&
        (despues ? (
          <p className="campo-ayuda">
            Las cargás después en Agenda → Tarjetas.{' '}
            <button type="button" className="boton-enlace" onClick={() => setDespues(false)}>
              Cargarlas ahora
            </button>
          </p>
        ) : (
          <>
            <span className="bloque-titulo">¿Cuándo cierra y vence tu próximo resumen?</span>
            <FechasResumen cierre={fechas.cierre} vto={fechas.vto} onCambiar={setFechas} />
            <p className="campo-ayuda">{AYUDA_FECHAS}</p>
            <button type="button" className="boton-texto alinear-izquierda" onClick={() => setDespues(true)}>
              Lo cargo después
            </button>
          </>
        ))}

      {error && <p className="error chico">{error}</p>}
      <div className="crear-opcion-fila">
        <button type="button" className="boton-chico" onClick={crear}>
          Agregar
        </button>
        <button type="button" className="boton-texto" onClick={onCancelar}>
          Cancelar
        </button>
      </div>
    </div>
  )
}
