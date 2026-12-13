import { useState } from 'react'
import { useDatos } from '../context/useDatos.js'
import { actualizarMedioPago, contarUsos, quitarMedioPago } from '../services/gastosService.js'
import { NOMBRE_MAX, NOMBRES_TIPO_MEDIO } from '../services/opciones.js'
import QuitarOpcion from './QuitarOpcion.jsx'

// Editar un medio de pago: el nombre y, en las tarjetas, el día de cierre y
// el de vencimiento. El tipo no se puede cambiar (lo explicamos en pantalla).
// `onQuitado(mensaje, listo)` se llama al quitarlo (borrado o archivado).
export default function EditarMedioPago({ medio, onGuardado, onQuitado }) {
  const { uid } = useDatos()
  const [nombre, setNombre] = useState(medio.nombre)
  const [diaCierre, setDiaCierre] = useState(medio.diaCierre ?? '')
  const [diaVencimiento, setDiaVencimiento] = useState(medio.diaVencimiento ?? '')
  const [error, setError] = useState('')
  const esCredito = medio.tipo === 'credito'

  function guardar(e) {
    e.preventDefault()
    setError('')
    try {
      // Escritura optimista: cerramos enseguida y avisamos si el servidor la rechaza.
      const listo = actualizarMedioPago(uid, medio, { nombre, diaCierre, diaVencimiento })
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
        <>
          <div className="grilla-2">
            <label className="campo">
              <span>Día de cierre</span>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                max="31"
                placeholder="Ej.: 25"
                value={diaCierre}
                onChange={(e) => setDiaCierre(e.target.value)}
              />
            </label>
            <label className="campo">
              <span>Día de vencimiento</span>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                max="31"
                placeholder="Ej.: 7"
                value={diaVencimiento}
                onChange={(e) => setDiaVencimiento(e.target.value)}
              />
            </label>
          </div>
          <p className="campo-ayuda">
            Ingresá los días que figuran en el resumen, así los gastos que cargues entran en el período real de la
            tarjeta. Si un mes cambian, las podés modificar de nuevo.
          </p>
        </>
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
