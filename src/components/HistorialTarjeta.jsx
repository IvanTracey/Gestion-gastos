import { useEffect, useMemo, useState } from 'react'
import { useDatos } from '../context/useDatos.js'
import { fechaCorta, nombreMes } from '../services/formato.js'
import { escucharMovimientos } from '../services/gastosService.js'
import { totalPesosDolares } from '../services/presentacion.js'
import { estadoConfirmacion, historialTarjeta, mismoDiaMeses, soloDia } from '../services/tarjetas.js'

const MESES_POR_TANDA = 12
const MESES_MAXIMO = 60

// "Ver resúmenes anteriores": los que ya vencieron, del más reciente al más
// antiguo, con su estado. Lee los movimientos recién al abrirse (12 meses, y
// "Ver más antiguos" suma de a 12), así la pestaña no carga todo el historial.
// Tocar uno abre el mismo panel que los actuales (compras y fechas).
// `adeuda` (calculado afuera, sin abrir la lista) marca con "!" que hay un
// resumen vencido sin pagar.
export default function HistorialTarjeta({ medio, periodos, hoy, adeuda = false, onVer }) {
  const { uid } = useDatos()
  const [abierto, setAbierto] = useState(false)
  const [meses, setMeses] = useState(MESES_POR_TANDA)
  const [movimientos, setMovimientos] = useState(null)
  const desde = useMemo(() => mismoDiaMeses(soloDia(hoy), -meses), [hoy, meses])

  useEffect(() => {
    if (!abierto || !uid) return
    const manana = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 1)
    return escucharMovimientos(uid, { desde, hasta: manana }, setMovimientos, (e) => console.error(e))
  }, [abierto, uid, desde, hoy])

  const lista = useMemo(
    () => (movimientos ? historialTarjeta(medio, periodos, movimientos, desde, hoy) : []),
    [movimientos, medio, periodos, desde, hoy],
  )

  // Para el panel: lo que falta pagar de un resumen viejo, con la forma de los de "A pagar".
  const pendienteDe = (r) =>
    r.estado === 'pendiente'
      ? {
          id: `resumen-${r.periodo.clave}`,
          esResumen: true,
          tipo: 'resumen',
          estado: 'pendiente',
          medio,
          periodo: r.periodo,
          fechaVto: r.periodo.vto,
          abierto: false,
          vencido: true,
          montos: r.falta,
          total: r.total,
          cubierto: { ARS: r.total.ARS - r.falta.ARS, USD: r.total.USD - r.falta.USD },
          // Para confirmarlo con el banco antes de pagarlo (PR #18). Los
          // anteriores de un resumen viejo no se suman: se ven uno por uno acá.
          confirmacion: estadoConfirmacion(r.periodo, r.total),
          anteriores: [],
        }
      : null

  return (
    <div className="historial">
      <button
        type="button"
        className="boton-texto historial-boton"
        aria-expanded={abierto}
        onClick={() => setAbierto((a) => !a)}
      >
        {abierto ? 'Ocultar resúmenes anteriores ▴' : 'Ver resúmenes anteriores ▾'}
        {adeuda && (
          <span className="historial-adeuda" aria-label="(hay uno sin pagar)">
            {' '}
            !
          </span>
        )}
      </button>
      {abierto &&
        (movimientos === null ? (
          <p className="texto-suave chico">Cargando…</p>
        ) : lista.length === 0 ? (
          <p className="texto-suave chico">No hay resúmenes anteriores con compras en los últimos {meses} meses.</p>
        ) : (
          <ul className="lista">
            {lista.map((r) => (
              <li key={r.periodo.clave}>
                <button
                  type="button"
                  className="fila-periodo"
                  onClick={() =>
                    onVer(r.periodo, { ARS: r.total.ARS, USD: r.total.USD, compras: r.compras }, pendienteDe(r))
                  }
                >
                  <span className="fila-periodo-textos">
                    <span className="fila-periodo-titulo">Resumen de {nombreMes(r.periodo.vto).toLowerCase()}</span>
                    <span className="texto-suave chico">Venció {fechaCorta(r.periodo.vto)}</span>
                    {r.estado === 'pagado' && <span className="etiqueta-pagado">✓ Pagado</span>}
                    {r.estado === 'antes' && <span className="etiqueta-pagado">✓ Ya estaba pagado</span>}
                    {r.estado === 'pendiente' && (
                      <span className="etiqueta-vencido">! Falta {totalPesosDolares(r.falta)}</span>
                    )}
                  </span>
                  <span className="fila-periodo-monto">{totalPesosDolares(r.total)} ›</span>
                </button>
              </li>
            ))}
          </ul>
        ))}
      {abierto && movimientos !== null && meses < MESES_MAXIMO && (
        <button type="button" className="boton-texto" onClick={() => setMeses((m) => m + MESES_POR_TANDA)}>
          Ver más antiguos
        </button>
      )}
    </div>
  )
}
