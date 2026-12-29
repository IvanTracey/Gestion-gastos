import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useDatos } from '../context/useDatos.js'
import { useHoy } from '../hooks/useHoy.js'
import { fijosEnTarjeta, planQuitarTarjeta } from '../services/fijos.js'
import { actualizarMedioPago, contarUsos, quitarMedioPago } from '../services/gastosService.js'
import { NOMBRE_MAX, NOMBRES_TIPO_MEDIO } from '../services/opciones.js'
import { Bloque, Chip } from './Opciones.jsx'
import QuitarOpcion from './QuitarOpcion.jsx'

// Editar un medio de pago: el nombre. El tipo no se puede cambiar (lo
// explicamos en pantalla) y las fechas de las tarjetas se cargan por
// resumen en Agenda → Tarjetas.
// `onQuitado(mensaje, listo)` se llama al quitarlo (borrado o archivado).
export default function EditarMedioPago({ medio, onGuardado, onQuitado }) {
  const { uid, fijos, categorias } = useDatos()
  const hoy = useHoy()
  const [nombre, setNombre] = useState(medio.nombre)
  const [error, setError] = useState('')
  const [destino, setDestino] = useState(null) // qué hacer con sus fijos: 'pasar' | 'terminar'
  const esCredito = medio.tipo === 'credito'
  const susFijos = esCredito ? fijosEnTarjeta(fijos, medio.id, hoy, { conPausados: true }).map((x) => x.fijo) : []
  const varios = susFijos.length > 1
  const nombres = susFijos
    .map((f) => f.concepto || categorias.find((c) => c.id === f.categoriaId)?.nombre || 'Un fijo')
    .join(', ')

  function quitar(usos) {
    const plan = destino ? planQuitarTarjeta(fijos, medio.id, destino, { seBorra: usos === 0, hoy }) : []
    onQuitado(usos > 0 ? 'Medio de pago archivado' : 'Medio de pago borrado', quitarMedioPago(uid, medio, usos, plan))
  }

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
        onQuitar={quitar}
        falta={susFijos.length > 0 && !destino}
      >
        {susFijos.length > 0 && (
          <Bloque
            titulo={`En esta tarjeta se ${varios ? 'cargan' : 'carga'} ${nombres}. ¿Qué hacemos con ${varios ? 'esos gastos fijos' : 'ese gasto fijo'}?`}
            nota={
              destino === 'pasar'
                ? `Desde el próximo vencimiento, ${varios ? 'los vas' : 'lo vas'} a ver en la Agenda, en “A pagar”, y elegís con qué pagar.`
                : destino === 'terminar'
                  ? `No se ${varios ? 'repiten' : 'repite'} más. Lo que ya se cargó queda como está.`
                  : null
            }
          >
            <div className="chips">
              <Chip activo={destino === 'pasar'} onClick={() => setDestino('pasar')}>
                {varios ? 'Los sigo pagando de otra forma' : 'Lo sigo pagando de otra forma'}
              </Chip>
              <Chip activo={destino === 'terminar'} onClick={() => setDestino('terminar')}>
                Dejar de repetir
              </Chip>
            </div>
          </Bloque>
        )}
      </QuitarOpcion>
    </form>
  )
}
