import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useDatos } from '../context/useDatos.js'
import { actualizarMedioPago, contarUsos, quitarMedioPago } from '../services/gastosService.js'
import { NOMBRE_MAX, NOMBRES_TIPO_MEDIO } from '../services/opciones.js'
import QuitarOpcion from './QuitarOpcion.jsx'

// Editar un medio de pago: el nombre. El tipo no se puede cambiar (lo
// explicamos en pantalla) y las fechas de las tarjetas se cargan por
// resumen en Agenda → Tarjetas.
// `onQuitado(mensaje, listo)` se llama al quitarlo (borrado o archivado).
export default function EditarMedioPago({ medio, onGuardado, onQuitado }) {
  const { uid } = useDatos()
  const [nombre, setNombre] = useState(medio.nombre)
  const [error, setError] = useState('')
  const esCredito = medio.tipo === 'credito'

  function guardar(e) {
    e.preventDefault()
    setError('')
    try {
      // Escritura optimista: cerramos enseguida y avisamos si el servidor la rechaza.
      const listo = actualizarMedioPago(uid, medio, { nombre })
      onGuardado(listo)
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <form className="form-carga" onSubmit={guardar} noValidate>
      <label className="campo">
        <span>Nombre</span>
        <input value={nombre} maxLength={NOMBRE_MAX} onChange={(e) => setNombre(e.target.value)} />
      </label>
      {/* Renombrar cambia el nombre también en los movimientos viejos (guardan el id). */}
      <p className="campo-ayuda">
        Si dejaste de usar este medio, no le cambies el nombre: quitalo y creá uno nuevo. Así tus movimientos anteriores
        siguen mostrando dónde pagaste.
      </p>

      <p className="campo-ayuda">
        Tipo: {NOMBRES_TIPO_MEDIO[medio.tipo]}. No se puede cambiar porque cambiaría el saldo de tus movimientos
        anteriores. Si te equivocaste, creá otro medio de pago.
      </p>

      {esCredito && (
        <p className="campo-ayuda">
          Las fechas de cierre y vencimiento se cargan y corrigen por resumen en{' '}
          <Link to="/agenda?ver=tarjetas">Agenda → Tarjetas</Link>.
        </p>
      )}

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="boton-primario">
        Guardar
      </button>

      <QuitarOpcion
        texto="Quitar medio de pago"
        que={{ nombre: 'el medio de pago', femenino: false }}
        contar={() => contarUsos(uid, 'medioPagoId', medio.id)}
        onQuitar={(usos) =>
          onQuitado(usos > 0 ? 'Medio de pago archivado' : 'Medio de pago borrado', quitarMedioPago(uid, medio, usos))
        }
      />
    </form>
  )
}
