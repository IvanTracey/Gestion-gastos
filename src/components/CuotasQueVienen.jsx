import { useEffect, useMemo, useState } from 'react'
import { useDatos } from '../context/useDatos.js'
import { cuotasQueVienen } from '../services/cuotas.js'
import { fechaCorta, formatearMoneda, nombreMes } from '../services/formato.js'
import { escucharMovimientos } from '../services/gastosService.js'
import { totalPesosDolares } from '../services/presentacion.js'
import { mismoDiaMeses, soloDia } from '../services/tarjetas.js'

const MESES = 24 // hasta dónde mira (una compra en 24 cuotas entra entera)

// "Cuotas que vienen" de una tarjeta (PR #20): cuánto ya está comprometido en
// cada uno de los próximos resúmenes y cuántas cuotas le quedan a cada compra.
// Como el historial, lee los movimientos futuros recién al abrirse.
export default function CuotasQueVienen({ medio, periodos, hoy }) {
  const { uid, categorias } = useDatos()
  const [abierto, setAbierto] = useState(false)
  const [movimientos, setMovimientos] = useState(null)

  useEffect(() => {
    if (!abierto || !uid) return
    const desde = soloDia(hoy)
    return escucharMovimientos(uid, { desde, hasta: mismoDiaMeses(desde, MESES + 2) }, setMovimientos, (e) =>
      console.error(e),
    )
  }, [abierto, uid, hoy])

  const { resumenes, compras } = useMemo(
    () => (movimientos ? cuotasQueVienen(medio, periodos, movimientos, hoy, MESES) : { resumenes: [], compras: [] }),
    [medio, periodos, movimientos, hoy],
  )

  return (
    <div className="historial">
      <button
        type="button"
        className="boton-texto historial-boton"
        aria-expanded={abierto}
        onClick={() => setAbierto((a) => !a)}
      >
        {abierto ? 'Ocultar cuotas que vienen ▴' : 'Cuotas que vienen ▾'}
      </button>
      {abierto &&
        (movimientos === null ? (
          <p className="texto-suave chico">Cargando…</p>
        ) : resumenes.length === 0 ? (
          <p className="texto-suave chico">No tenés cuotas en los próximos resúmenes.</p>
        ) : (
          <>
            <p className="texto-suave chico">
              Lo que ya está comprometido en los próximos resúmenes, sin contar el actual:
            </p>
            <ul className="lista">
              {resumenes.map((r) => (
                <li key={r.periodo.clave} className="fila-cuota">
                  <span className="fila-cuota-nombre">
                    Resumen de {nombreMes(r.periodo.vto).toLowerCase()}
                    <span className="etiqueta-suave"> · vence {fechaCorta(r.periodo.vto)}</span>
                  </span>
                  <span className="compra-periodo-monto">{totalPesosDolares(r.total)}</span>
                </li>
              ))}
            </ul>
            <p className="subtitulo chico">Compras en cuotas</p>
            <ul className="lista">
              {compras.map((c) => (
                <li key={c.id} className="fila-cuota">
                  <span className="fila-cuota-nombre">
                    {c.concepto || categorias.find((x) => x.id === c.categoriaId)?.nombre || 'Compra en cuotas'}
                    <span className="etiqueta-suave">
                      {' '}
                      · quedan {c.quedan} de {c.cuotas}
                    </span>
                  </span>
                  <span className="compra-periodo-monto">{formatearMoneda(c.monto, c.moneda)}</span>
                </li>
              ))}
            </ul>
          </>
        ))}
    </div>
  )
}
