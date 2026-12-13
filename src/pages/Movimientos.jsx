import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import BottomSheet from '../components/BottomSheet.jsx'
import DetalleMovimiento from '../components/DetalleMovimiento.jsx'
import FilaMovimiento from '../components/FilaMovimiento.jsx'
import Filtros from '../components/Filtros.jsx'
import FormularioMovimiento from '../components/FormularioMovimiento.jsx'
import MarcarPagado from '../components/MarcarPagado.jsx'
import { useAvisos } from '../context/useAvisos.js'
import { useDatos } from '../context/useDatos.js'
import { agruparPorDia, filtrarMovimientos, TIPOS_FILTRO, totalesPorMoneda } from '../services/calculos.js'
import { etiquetaDia, formatearMoneda, inicioDeMes, nombreMes, sumarMeses } from '../services/formato.js'
import { borrarMovimiento, escucharMovimientos, restaurarMovimiento } from '../services/gastosService.js'

const SIN_MOVIMIENTOS = [] // fuera del componente: siempre la misma lista vacía

// Nombres de los filtros en la dirección de la página: /movimientos?tipo=gasto&categoria=g-super
// Guardarlos ahí permite llegar ya filtrado desde otra pantalla (el inicio) y
// que el filtro se mantenga al cambiar de mes.
const PARAMS = { tipo: 'tipo', categoriaId: 'categoria', medioPagoId: 'medio' }
const NOMBRE_TIPO = { gasto: 'Gastos', ingreso: 'Ingresos', agendado: 'Agendados' }

// Lista de movimientos de un mes, agrupada por día, con los totales arriba
// (de lo que se ve: si hay filtros, los totales son de lo filtrado).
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
  // Qué muestra el panel del movimiento elegido: 'detalle' | 'pagar' | 'editar'
  const [modo, setModo] = useState('detalle')
  const [verFiltros, setVerFiltros] = useState(false)

  // Filtros: se leen de la dirección (?tipo=…&categoria=…&medio=…).
  const [params, setParams] = useSearchParams()
  const tipoParam = params.get(PARAMS.tipo)
  const filtros = {
    tipo: TIPOS_FILTRO.includes(tipoParam) ? tipoParam : null,
    categoriaId: params.get(PARAMS.categoriaId),
    medioPagoId: params.get(PARAMS.medioPagoId),
  }
  const hayFiltros = Boolean(filtros.tipo || filtros.categoriaId || filtros.medioPagoId)

  function cambiarFiltro(clave, valor) {
    // replace: cambiar un filtro no agrega una entrada al historial del botón "atrás".
    setParams(
      (actuales) => {
        const nuevos = new URLSearchParams(actuales)
        if (valor) nuevos.set(PARAMS[clave], valor)
        else nuevos.delete(PARAMS[clave])
        return nuevos
      },
      { replace: true },
    )
  }
  const limpiarFiltros = () => setParams({}, { replace: true })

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
  const delMes = cargando ? SIN_MOVIMIENTOS : resultado.movimientos
  // Dependencias "sueltas" (y no el objeto filtros), así el cálculo se rehace solo si cambia algún valor.
  const movimientos = useMemo(
    () =>
      filtrarMovimientos(delMes, {
        tipo: filtros.tipo,
        categoriaId: filtros.categoriaId,
        medioPagoId: filtros.medioPagoId,
      }),
    [delMes, filtros.tipo, filtros.categoriaId, filtros.medioPagoId],
  )
  const grupos = useMemo(() => agruparPorDia(movimientos), [movimientos])
  const totales = useMemo(() => totalesPorMoneda(movimientos), [movimientos])
  const hayUsd = movimientos.some((m) => m.moneda === 'USD')
  const esMesActual = mes.getTime() === mesActual.getTime()

  const cerrarDetalle = useCallback(() => {
    setElegido(null)
    setModo('detalle')
  }, [])
  const cerrarFiltros = useCallback(() => setVerFiltros(false), [])

  function alEditar({ listo }) {
    cerrarDetalle()
    mostrarAviso({ mensaje: 'Cambios guardados' })
    listo.catch((e) => mostrarAviso({ mensaje: `No se pudo guardar: ${e.message}`, error: true }))
  }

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
    mostrarAviso({
      mensaje: mov.tipo === 'ajuste' ? 'Ajuste borrado' : 'Movimiento borrado',
      accion: {
        texto: 'Deshacer',
        alTocar: () => {
          restaurarMovimiento(uid, mov).catch((e) =>
            mostrarAviso({ mensaje: `No se pudo deshacer: ${e.message}`, error: true }),
          )
          mostrarAviso({ mensaje: 'Listo, lo recuperamos.' })
        },
      },
    })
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

      {/* Filtros: el botón abre el panel; los activos se ven como chips que se quitan con ✕ */}
      <div className="barra-filtros">
        <button type="button" className={`chip ${hayFiltros ? 'activo' : ''}`} onClick={() => setVerFiltros(true)}>
          Filtrar
        </button>
        {filtros.tipo && (
          <FiltroActivo texto={NOMBRE_TIPO[filtros.tipo]} onQuitar={() => cambiarFiltro('tipo', null)} />
        )}
        {filtros.categoriaId && (
          <FiltroActivo
            texto={categoriasPorId[filtros.categoriaId]?.nombre ?? 'Categoría'}
            onQuitar={() => cambiarFiltro('categoriaId', null)}
          />
        )}
        {filtros.medioPagoId && (
          <FiltroActivo
            texto={mediosPorId[filtros.medioPagoId]?.nombre ?? 'Medio de pago'}
            onQuitar={() => cambiarFiltro('medioPagoId', null)}
          />
        )}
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
        hayFiltros ? (
          <div className="vacio">
            <p className="texto-suave">No hay movimientos con estos filtros en {nombreMes(mes).toLowerCase()}.</p>
            <button type="button" className="boton-texto" onClick={limpiarFiltros}>
              Quitar filtros
            </button>
          </div>
        ) : (
          <p className="texto-suave vacio">
            No hay movimientos en {nombreMes(mes).toLowerCase()}.{esMesActual && ' Tocá el + para cargar el primero.'}
          </p>
        )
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

      <BottomSheet abierto={Boolean(elegido)} onCerrar={cerrarDetalle} titulo={tituloPanel(modo, elegido)}>
        {elegido && modo === 'pagar' && (
          <MarcarPagado mov={elegido} onListo={alConfirmarPago} onEditar={() => setModo('editar')} />
        )}
        {elegido && modo === 'editar' && <FormularioMovimiento original={elegido} onGuardado={alEditar} />}
        {elegido && modo === 'detalle' && (
          <DetalleMovimiento
            mov={elegido}
            categoriasPorId={categoriasPorId}
            mediosPorId={mediosPorId}
            onBorrar={borrar}
            onMarcarPagado={() => setModo('pagar')}
            onEditar={() => setModo('editar')}
          />
        )}
      </BottomSheet>

      <BottomSheet abierto={verFiltros} onCerrar={cerrarFiltros} titulo="Filtrar movimientos">
        {verFiltros && (
          <Filtros
            filtros={filtros}
            onCambiar={cambiarFiltro}
            onLimpiar={limpiarFiltros}
            onListo={cerrarFiltros}
            categorias={categorias}
            mediosPago={mediosPago}
          />
        )}
      </BottomSheet>
    </section>
  )
}

function tituloPanel(modo, mov) {
  if (modo === 'editar') return 'Editar movimiento'
  if (modo === 'pagar') return mov?.tipo === 'ingreso' ? 'Marcar como cobrado' : 'Marcar como pagado'
  return 'Movimiento'
}

// Un filtro activo, como chip con ✕ para quitarlo.
function FiltroActivo({ texto, onQuitar }) {
  return (
    <button
      type="button"
      className="chip activo filtro-activo"
      onClick={onQuitar}
      aria-label={`Quitar filtro: ${texto}`}
    >
      {texto} <span aria-hidden="true">✕</span>
    </button>
  )
}
