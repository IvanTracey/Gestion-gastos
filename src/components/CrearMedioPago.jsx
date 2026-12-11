import { useState } from 'react'
import { NOMBRE_MAX, NOMBRES_TIPO_MEDIO } from '../services/opciones.js'
import { Chip } from './Opciones.jsx'

// Mini formulario para agregar un medio de pago desde la carga.
// El tipo decide cómo cuenta para el saldo, por eso se elige de una lista fija.
// `permitirCredito` es false en los ingresos (la plata no entra a una tarjeta).
export default function CrearMedioPago({ onCrear, onCancelar, permitirCredito }) {
  const [nombre, setNombre] = useState('')
  const [tipo, setTipo] = useState('cuenta')
  const [diaCierre, setDiaCierre] = useState('')
  const [diaVencimiento, setDiaVencimiento] = useState('')
  const [error, setError] = useState('')

  const tipos = permitirCredito ? ['efectivo', 'cuenta', 'credito'] : ['efectivo', 'cuenta']

  function crear() {
    try {
      onCrear({
        nombre,
        tipo,
        diaCierre: tipo === 'credito' ? diaCierre : null,
        diaVencimiento: tipo === 'credito' ? diaVencimiento : null,
      })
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

      {tipo === 'credito' && (
        <div className="grilla-2">
          <label className="campo">
            <span>Día de cierre (opcional)</span>
            <input
              type="number"
              inputMode="numeric"
              min="1"
              max="31"
              value={diaCierre}
              onChange={(e) => setDiaCierre(e.target.value)}
            />
          </label>
          <label className="campo">
            <span>Día de vencimiento (opcional)</span>
            <input
              type="number"
              inputMode="numeric"
              min="1"
              max="31"
              value={diaVencimiento}
              onChange={(e) => setDiaVencimiento(e.target.value)}
            />
          </label>
        </div>
      )}

      {tipo === 'credito' && (
        <p className="campo-ayuda">Si no las sabés ahora, completalas después en Ajustes → Medios de pago.</p>
      )}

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
