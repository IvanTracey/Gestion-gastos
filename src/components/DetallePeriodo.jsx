import { useState } from 'react'
import { useAvisos } from '../context/useAvisos.js'
import { useDatos } from '../context/useDatos.js'
import { fechaAInput, fechaCorta, fechaDesdeInput, formatearMoneda } from '../services/formato.js'
import { guardarPeriodo } from '../services/gastosService.js'
import { validarFechasResumen } from '../services/tarjetas.js'
import FechasResumen, { AYUDA_FECHAS } from './FechasResumen.jsx'
import { totalPesosDolares } from '../services/presentacion.js'

// Un resumen de una tarjeta: sus fechas (para cargarlas o corregirlas) y las
// compras que lo forman. Sin `periodo`, es "Cargar fechas" de una tarjeta que
// todavía no tiene ninguna.
// `pendiente`: lo que falta pagar de este resumen (null si no falta nada).
export default function DetallePeriodo({ medio, periodo, datos, categoriasPorId, pendiente, onPagar, onListo }) {
  const { uid } = useDatos()
  const { mostrarAviso } = useAvisos()
  const inicial = {
    cierre: periodo ? fechaAInput(periodo.cierre) : '',
    vto: periodo ? fechaAInput(periodo.vto) : '',
  }
  const [fechas, setFechas] = useState(inicial)
  const [error, setError] = useState('')
  const cambio = fechas.cierre !== inicial.cierre || fechas.vto !== inicial.vto
  // Ya pagado: corregir las fechas puede mover compras a otro resumen. Se confirma antes.
  const tieneCompras = datos && (datos.ARS > 0 || datos.USD > 0)
  const yaPagado = Boolean(periodo) && !pendiente && (tieneCompras || periodo.pagadoAntes)
  const [confirmando, setConfirmando] = useState(false)

  function guardar(e) {
    e.preventDefault()
    const cierre = fechas.cierre ? fechaDesdeInput(fechas.cierre) : null
    const vto = fechas.vto ? fechaDesdeInput(fechas.vto) : null
    const problema = validarFechasResumen(cierre, vto)
    if (problema) return setError(problema)
    if (yaPagado && !confirmando) return setConfirmando(true)
    try {
      // Escritura optimista: cerramos y avisamos si el servidor la rechaza.
      guardarPeriodo(uid, medio.id, periodo?.clave ?? null, { cierre, vto }).catch((err) =>
        mostrarAviso({ mensaje: `No se pudieron guardar las fechas: ${err.message}`, error: true }),
      )
      mostrarAviso({ mensaje: 'Fechas guardadas' })
      onListo()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="form-carga">
      {pendiente && (
        <button type="button" className="boton-primario" onClick={() => onPagar(pendiente)}>
          Pagar resumen · {totalPesosDolares(pendiente.montos)}
        </button>
      )}
      {yaPagado && <p className="etiqueta-pagado">✓ Este resumen está pagado</p>}

      {!periodo && (
        <p className="texto-suave">
          ¿Cuándo cierra y vence el próximo resumen de <strong>{medio.nombre}</strong>?
        </p>
      )}
      <form onSubmit={guardar} noValidate className="form-carga">
        <FechasResumen cierre={fechas.cierre} vto={fechas.vto} onCambiar={setFechas} />
        <p className="campo-ayuda">{AYUDA_FECHAS}</p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {confirmando ? (
          <div className="detalle-confirmar" role="alert">
            <p>
              Este resumen ya está pagado. Si cambiás las fechas, algunas compras pueden pasar a otro resumen y quedar
              pendientes. ¿Guardar igual?
            </p>
            <div className="grilla-2">
              <button type="button" className="boton-secundario" onClick={() => setConfirmando(false)}>
                Cancelar
              </button>
              <button type="submit" className="boton-primario">
                Sí, guardar
              </button>
            </div>
          </div>
        ) : (
          <button
            type="submit"
            className={pendiente ? 'boton-secundario acento' : 'boton-primario'}
            disabled={periodo && !cambio}
          >
            {periodo ? 'Guardar fechas' : 'Cargar fechas'}
          </button>
        )}
      </form>

      {periodo && datos && (
        <>
          <div className="seccion-titulo">
            <h3 className="subtitulo">Compras</h3>
            <span className="seccion-total">{totalPesosDolares(datos)}</span>
          </div>
          {datos.compras.length === 0 ? (
            <p className="texto-suave chico">Todavía no hay compras en este resumen.</p>
          ) : (
            <ul className="lista compras-periodo">
              {datos.compras.map((m) => (
                <li key={m.id} className="compra-periodo">
                  <span className="texto-suave chico">{fechaCorta(m.fecha)}</span>
                  <span className="compra-periodo-nombre">
                    {m.concepto || categoriasPorId[m.categoriaId]?.nombre || 'Sin categoría'}
                  </span>
                  <span className="compra-periodo-monto">{formatearMoneda(m.monto, m.moneda)}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}
