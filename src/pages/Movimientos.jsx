import { useCallback, useEffect, useMemo, useState } from 'react'
import BottomSheet from '../components/BottomSheet.jsx'
import DetalleMovimiento from '../components/DetalleMovimiento.jsx'
import FilaMovimiento from '../components/FilaMovimiento.jsx'
import MarcarPagado from '../components/MarcarPagado.jsx'
import { useAvisos } from '../context/useAvisos.js'
import { useDatos } from '../context/useDatos.js'
import { agruparPorDia, totalesPorMoneda } from '../services/calculos.js'
import { etiquetaDia, formatearMoneda, inicioDeMes, nombreMes, sumarMeses } from '../services/formato.js'
import { borrarMovimiento, escucharMovimientos } from '../services/gastosService.js'

const SIN_MOVIMIENTOS = [] // fuera del componente: siempre la misma lista vacía

// Lista de movimientos de un mes, agrupada por día, con los totales arriba.
// Los filtros (por categoría, medio, tipo) llegan en un próximo paso.
export default function Movimientos() {
  const { uid, categorias, mediosPago } = useDatos()
  const { mostrarAviso } = useAvisos()
  // El mes actual se calcula una sola vez, al abrir la pantalla.
  const [mesActual] = useState(() => inicioDeMes(new Date()))
  const [mes, setMes] = useState(mesActual)
  // Movimientos y el mes al que pertenecen: si el mes no coincide con el
  // elegido, es que todavía estamos esperando los datos nuevos.
  const [resultado, setResultado] = useState({ mes: null, movimientos: [] })
  const [error, setError] = useState('')
  const [elegido, setElegido] = useState(null)
  const [pagando, setPagando] = useState(false) // en el panel: detalle o "marcar como pagado"

  // Escucha en vivo el mes elegido: lo que cargues con el "+" aparece solo.
  useEffect(() => {
    if (!uid) return
    const desde = mes
    return escucharMovimientos(
      uid,
      { desde, hasta: sumarMeses(mes, 1) },
      (movimientos) => {
        setError('')
        setResultado({ mes: desde, movimientos })
      },
      (e) => {
        console.error(e)
        setError('No se pudieron cargar los movimientos. Revisá tu conexión.')
      },
    )
  }, [uid, mes])

  // useMemo: estos cálculos se rehacen solo cuando cambian sus datos, no en cada render.
  const categoriasPorId = useMemo(() => Object.fromEntries(categorias.map((c) => [c.id, c])), [categorias])
  const mediosPorId = useMemo(() => Object.fromEntries(mediosPago.map((m) => [m.id, m])), [mediosPago])
  const cargando = resultado.mes !== mes
  const movimientos = cargando ? SIN_MOVIMIENTOS : resultado.movimientos
  const grupos = useMemo(() => agruparPorDia(movimientos), [movimientos])
  const totales = useMemo(() => totalesPorMoneda(movimientos), [movimientos])
  const hayUsd = movimientos.some((m) => m.moneda === 'USD')
  const esMesActual = mes.getTime() === mesActual.getTime()

  const cerrarDetalle = useCallback(() => {
    setElegido(null)
    setPagando(false)
  }, [])

  function alConfirmarPago(listo) {
    const esIngreso = elegido.tipo === 'ingreso'
    cerrarDetalle()
    mostrarAviso({ mensaje: esIngreso ? 'Marcado como cobrado' : 'Marcado como pagado' })
    listo.catch((e) => mostrarAviso({ mensaje: `No se pudo guardar: ${e.message}`, error: true }))
  }

  function borrar(mov) {
    setElegido(null)
    borrarMovimiento(uid, mov.id, mov.categoriaId).catch((e) =>
      mostrarAviso({ mensaje: `No se pudo borrar: ${e.message}`, error: true }),
    )
    mostrarAviso({ mensaje: 'Movimiento borrado' })
  }

  return (
    <section>
      <header className="pantalla-header">
        <h1>Movimientos</h1>
      </header>

      <div className="selector-mes">
        <button
          type="button"
          className="boton-icono"
          aria-label="Mes anterior"
          onClick={() => setMes((m) => sumarMeses(m, -1))}
        >
          ‹
        </button>
        <span className="selector-mes-nombre">{nombreMes(mes)}</span>
        <button
          type="button"
          className="boton-icono"
          aria-label="Mes siguiente"
          onClick={() => setMes((m) => sumarMeses(m, 1))}
        >
          ›
        </button>
      </div>

      {error && (
        <p className="aviso" role="alert">
          {error}
        </p>
      )}

      {/* Totales del mes en filas a lo ancho: entra cualquier monto. Con
          movimientos en dólares, se suma una columna USD. */}
      {!cargando && movimientos.length > 0 && (
        <dl className={`totales-mes ${hayUsd ? 'con-usd' : ''}`}>
          {[
            ['Gastos', 'gastos', ''],
            ['Ingresos', 'ingresos', 'positivo'],
            ['A pagar', 'aPagar', 'alerta'],
            // "A cobrar" solo aparece si hay ingresos agendados este mes.
            ...(totales.ARS.aCobrar || totales.USD.aCobrar ? [['A cobrar', 'aCobrar', 'positivo']] : []),
          ].map(([etiqueta, clave, clase]) => (
            <div key={clave} className="totales-fila">
              <dt>{etiqueta}</dt>
              <dd className={clase}>{formatearMoneda(totales.ARS[clave], 'ARS')}</dd>
              {hayUsd && <dd className={clase}>{formatearMoneda(totales.USD[clave], 'USD')}</dd>}
            </div>
          ))}
        </dl>
      )}

      {cargando ? (
        <p className="texto-suave">Cargando…</p>
      ) : movimientos.length === 0 ? (
        <p className="texto-suave vacio">
          No hay movimientos en {nombreMes(mes).toLowerCase()}.{esMesActual && ' Tocá el + para cargar el primero.'}
        </p>
      ) : (
        grupos.map((g) => (
          <section key={g.clave} className="grupo-dia">
            <h2 className="grupo-dia-titulo">{etiquetaDia(g.fecha)}</h2>
            <ul className="lista">
              {g.movimientos.map((mov) => (
                <FilaMovimiento
                  key={mov.id}
                  mov={mov}
                  categoriasPorId={categoriasPorId}
                  mediosPorId={mediosPorId}
                  onTocar={setElegido}
                />
              ))}
            </ul>
          </section>
        ))
      )}

      <BottomSheet
        abierto={Boolean(elegido)}
        onCerrar={cerrarDetalle}
        titulo={pagando ? (elegido?.tipo === 'ingreso' ? 'Marcar como cobrado' : 'Marcar como pagado') : 'Movimiento'}
      >
        {elegido &&
          (pagando ? (
            <MarcarPagado mov={elegido} onListo={alConfirmarPago} />
          ) : (
            <DetalleMovimiento
              mov={elegido}
              categoriasPorId={categoriasPorId}
              mediosPorId={mediosPorId}
              onBorrar={borrar}
              onMarcarPagado={() => setPagando(true)}
            />
          ))}
      </BottomSheet>
    </section>
  )
}
