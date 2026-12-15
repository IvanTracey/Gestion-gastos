import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import BottomSheet from '../components/BottomSheet.jsx'
import DetallePeriodo from '../components/DetallePeriodo.jsx'
import FilaPendiente from '../components/FilaPendiente.jsx'
import FormularioMovimiento from '../components/FormularioMovimiento.jsx'
import MarcarPagado from '../components/MarcarPagado.jsx'
import { Segmentado } from '../components/Opciones.jsx'
import TarjetasAgenda from '../components/TarjetasAgenda.jsx'
import { useAvisos } from '../context/useAvisos.js'
import { useDatos } from '../context/useDatos.js'
import {
  GRUPOS_VENCIMIENTO,
  grupoDeVencimiento,
  pendientesPorMes,
  proyeccionMesSiguiente,
  totalACobrar,
  totalAPagar,
} from '../services/calculos.js'
import { formatearMoneda, inicioDeMes, nombreMes, sumarMeses } from '../services/formato.js'
import { escucharPendientes, marcarResumenPagadoAntes, obtenerSaldos } from '../services/gastosService.js'
import { comprasPorPeriodo, faltanFechasTarjeta } from '../services/tarjetas.js'
import { useHoy } from '../hooks/useHoy.js'
import { useResumenes } from '../hooks/useResumenes.js'
import PagarResumen from '../components/PagarResumen.jsx'
import { useBorrarMovimiento } from '../hooks/useBorrarMovimiento.js'

// Total de una sección por moneda: "$ 45.000 · US$ 20" (los dólares solo si hay).
function totalTexto(movs, sumar) {
  const ars = sumar(movs, 'ARS')
  const usd = sumar(movs, 'USD')
  return [formatearMoneda(ars, 'ARS'), usd ? formatearMoneda(usd, 'USD') : null].filter(Boolean).join(' · ')
}

// Ordenados por vencimiento: lo más urgente (o ya vencido) primero.
const porVencimiento = (a, b) => a.fechaVto - b.fechaVto

const fechaCortaVto = (f) => f.toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric' })

// Primera palabra de "Diciembre 2026".
const soloMes = (fecha) => nombreMes(fecha).split(' ')[0]

// ¿Hay algo vencido (pagos) o atrasado (cobros)? Para marcar la pestaña con "!".
function hayVencido(pendientes, hoy, tipo) {
  return (pendientes ?? []).some(
    (m) => (tipo === 'cobrar') === (m.tipo === 'ingreso') && grupoDeVencimiento(m.fechaVto, hoy) === 'vencido',
  )
}

// Título de cada grupo de la lista.
function tituloGrupo(grupo, tipo, hoy) {
  if (grupo === 'vencido') return tipo === 'pagar' ? '! Vencidos' : '! Atrasados'
  if (grupo === 'actual') return soloMes(hoy)
  if (grupo === 'siguiente') return soloMes(sumarMeses(inicioDeMes(hoy), 1))
  return 'Más adelante'
}

// Lista de pagos o cobros agrupada por mes, con el subtotal de cada grupo.
// Solo aparecen los grupos que tienen algo.
function ListaPorMes({ movs, tipo, hoy, categoriasPorId, onTocar, sumar }) {
  const grupos = GRUPOS_VENCIMIENTO.map((g) => ({
    grupo: g,
    movs: movs.filter((m) => grupoDeVencimiento(m.fechaVto, hoy) === g),
  })).filter((g) => g.movs.length > 0)
  return grupos.map(({ grupo, movs: delGrupo }) => (
    <div key={grupo} className={`grupo-mes ${grupo === 'vencido' ? 'vencido' : ''}`}>
      <div className="grupo-mes-titulo">
        <span>{tituloGrupo(grupo, tipo, hoy)}</span>
        <span>{totalTexto(delGrupo, sumar)}</span>
      </div>
      <ul className="lista">
        {delGrupo.map((mov) => (
          <FilaPendiente key={mov.id} mov={mov} categoriasPorId={categoriasPorId} onTocar={onTocar} />
        ))}
      </ul>
    </div>
  ))
}

const plataDe = (monto, moneda) => formatearMoneda(monto, moneda)

// "Cómo llegás a fin de {mes que viene}": hoy tenés − pagos + cobros agendados
// hasta entonces (lo vencido incluido). Si no hay cobros agendados para el mes
// que viene, lo avisa: casi nadie agenda el sueldo y la cuenta quedaría corta.
function Proyeccion({ saldos, problema, pendientes, hoy }) {
  const [abierta, setAbierta] = useState(false)
  const siguiente = soloMes(sumarMeses(inicioDeMes(hoy), 1))
  const monedas = ['ARS', 'USD'].filter(
    (m) => m === 'ARS' || pendientes.some((p) => p.moneda === 'USD') || (saldos?.USD ?? 0) !== 0,
  )
  const datos = monedas.map((moneda) => {
    const porMes = pendientesPorMes(pendientes, moneda, hoy)
    return { moneda, porMes, cuenta: saldos ? proyeccionMesSiguiente(saldos[moneda], porMes) : null }
  })
  if (
    datos.every(
      (d) =>
        d.porMes.aPagar.vencido + d.porMes.aPagar.actual + d.porMes.aPagar.siguiente === 0 &&
        d.porMes.aCobrar.vencido + d.porMes.aCobrar.actual + d.porMes.aCobrar.siguiente === 0,
    )
  )
    return null
  const sinCobros = datos.every((d) => d.porMes.aCobrar.siguiente === 0)

  // Resumen en una línea (pesos); al tocarla se despliega la cuenta completa.
  const principal = datos[0]
  const resumen =
    saldos === null
      ? problema
        ? 'sin conexión'
        : 'calculando…'
      : `te quedaría ${plataDe(principal.cuenta.resultado, principal.moneda)}`

  return (
    <div className="tarjeta-dato proyeccion">
      <button type="button" className="proyeccion-linea" aria-expanded={abierta} onClick={() => setAbierta((a) => !a)}>
        <span>
          Fin de {siguiente.toLowerCase()}:{' '}
          <strong className={principal.cuenta && principal.cuenta.resultado < 0 ? 'negativo' : ''}>{resumen}</strong>
          {sinCobros && saldos !== null && <span className="alerta-texto"> !</span>}
        </span>
        <span className="texto-suave" aria-hidden="true">
          {abierta ? '▴' : '▾'}
        </span>
      </button>
      {abierta && (
        <>
          {saldos === null ? (
            <p className="texto-suave chico">
              {problema ? 'Sin conexión: esta cuenta necesita tu saldo del servidor.' : 'Calculando…'}
            </p>
          ) : (
            datos.map(({ moneda, porMes, cuenta }) => (
              <dl key={moneda} className="cuenta">
                {monedas.length > 1 && <dt className="cuenta-moneda">{moneda === 'USD' ? 'Dólares' : 'Pesos'}</dt>}
                <div>
                  <dt>Hoy tenés</dt>
                  <dd>{plataDe(saldos[moneda], moneda)}</dd>
                </div>
                <div>
                  <dt>
                    − Pagos hasta {siguiente.toLowerCase()}
                    {porMes.aPagar.vencido > 0 && ' (con lo vencido)'}
                  </dt>
                  <dd>{plataDe(cuenta.pagos, moneda)}</dd>
                </div>
                <div>
                  <dt>+ Cobros hasta {siguiente.toLowerCase()}</dt>
                  <dd>{plataDe(cuenta.cobros, moneda)}</dd>
                </div>
                <div className="cuenta-total">
                  <dt>= Te quedaría</dt>
                  <dd className={cuenta.resultado < 0 ? 'negativo' : 'positivo'}>
                    {plataDe(cuenta.resultado, moneda)}
                  </dd>
                </div>
              </dl>
            ))
          )}
          {sinCobros && (
            <p className="campo-ayuda">
              ! No tenés cobros agendados en {siguiente.toLowerCase()}. Si cobrás un sueldo, agendalo para que esta
              cuenta sea real.
            </p>
          )}
        </>
      )}
    </div>
  )
}

// "Agenda": lo agendado para pagar y para cobrar (y, con el PR de tarjetas, los
// resúmenes). Tocar uno abre "Marcar como pagado/cobrado".
export default function Agenda() {
  const { uid, categorias, periodos } = useDatos()
  const location = useLocation()
  const navegar = useNavigate()
  // Pestaña elegida, en la dirección (?ver=pagar|cobrar|tarjetas): así el inicio
  // puede abrir una en particular y al recargar se queda donde estaba.
  const [params, setParams] = useSearchParams()
  const ver = ['pagar', 'cobrar', 'tarjetas'].includes(params.get('ver')) ? params.get('ver') : 'pagar'
  const cambiarPestana = (valor) => setParams({ ver: valor }, { replace: true })
  const { mostrarAviso } = useAvisos()
  const [pendientes, setPendientes] = useState(null) // null = cargando
  const [elegido, setElegido] = useState(null)
  const [editando, setEditando] = useState(false) // en el panel: marcar como pagado o editar
  const hoy = useHoy() // se actualiza si la app queda abierta de un día para otro
  // Tarjetas: compras y pagos de los últimos meses, y los resúmenes que faltan pagar.
  const { movimientos: compras, tarjetas, resumenes } = useResumenes(hoy)
  // Panel de un período ({ medio, periodo, datos }; sin periodo = cargar fechas)
  // y panel para pagar un resumen (el item de "A pagar").
  const [resumen, setResumen] = useState(null)
  const [pagando, setPagando] = useState(null)
  // Saldo para la proyección: se pide al abrir, al volver a la app y después de marcar algo.
  const [saldos, setSaldos] = useState(null)
  const [problemaSaldo, setProblemaSaldo] = useState(false)
  const [version, setVersion] = useState(1)

  useEffect(() => {
    if (!uid) return
    let vigente = true
    obtenerSaldos(uid)
      .then((s) => {
        if (!vigente) return
        setSaldos(s)
        setProblemaSaldo(false)
      })
      .catch((e) => {
        console.error(e)
        if (vigente) setProblemaSaldo(true)
      })
    return () => {
      vigente = false
    }
  }, [uid, version])

  // Enlaces viejos con "#tarjetas" abren la pestaña Tarjetas.
  useEffect(() => {
    if (location.hash === '#tarjetas') navegar('/agenda?ver=tarjetas', { replace: true })
  }, [location.hash, navegar])

  // Lo agendado más los resúmenes de tarjeta (un pago más, en el mes en que vence).
  const conResumenes = useMemo(() => [...(pendientes ?? []), ...resumenes], [pendientes, resumenes])
  // Avisos en las pestañas: algo vencido o atrasado, o tarjetas sin fechas.
  const vencidoPagar = hayVencido(conResumenes, hoy, 'pagar')
  const vencidoCobrar = hayVencido(pendientes, hoy, 'cobrar')
  const tarjetasSinFechas = tarjetas.some((m) => faltanFechasTarjeta(m, periodos))

  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState === 'visible') setVersion((v) => v + 1)
    }
    document.addEventListener('visibilitychange', alVolver)
    return () => document.removeEventListener('visibilitychange', alVolver)
  }, [])

  useEffect(() => {
    if (!uid) return
    return escucharPendientes(uid, setPendientes, (e) => {
      console.error(e)
      mostrarAviso({ mensaje: 'No se pudieron cargar los pendientes. Revisá tu conexión.', error: true })
    })
  }, [uid, mostrarAviso])

  const categoriasPorId = useMemo(() => Object.fromEntries(categorias.map((c) => [c.id, c])), [categorias])
  const aPagar = useMemo(() => conResumenes.filter((m) => m.tipo !== 'ingreso').sort(porVencimiento), [conResumenes])
  // Tocar un item: un resumen se paga en su panel; lo agendado, en el de siempre.
  const tocarItem = (item) => (item.esResumen ? setPagando(item) : setElegido(item))

  // Compras de un período (para el panel del resumen).
  const datosDe = (medio, periodo) => comprasPorPeriodo([periodo], compras ?? [], medio.id)[periodo.clave]

  function alPagar(listo) {
    setPagando(null)
    mostrarAviso({ mensaje: 'Resumen pagado' })
    listo
      .then(() => setVersion((v) => v + 1))
      .catch((e) => mostrarAviso({ mensaje: `No se pudo guardar el pago: ${e.message}`, error: true }))
  }

  function yaEstabaPagado(item) {
    setPagando(null)
    const falla = (e) => mostrarAviso({ mensaje: `No se pudo guardar: ${e.message}`, error: true })
    marcarResumenPagadoAntes(uid, item.periodo).catch(falla)
    mostrarAviso({
      mensaje: 'Marcado como pagado',
      accion: { texto: 'Deshacer', alTocar: () => marcarResumenPagadoAntes(uid, item.periodo, false).catch(falla) },
    })
  }
  const aCobrar = useMemo(
    () => (pendientes ?? []).filter((m) => m.tipo === 'ingreso').sort(porVencimiento),
    [pendientes],
  )
  const cerrar = useCallback(() => {
    setElegido(null)
    setEditando(false)
  }, [])

  const borrarMov = useBorrarMovimiento()

  function alEditar({ listo }) {
    cerrar()
    mostrarAviso({ mensaje: 'Cambios guardados' })
    listo.catch((e) => mostrarAviso({ mensaje: `No se pudo guardar: ${e.message}`, error: true }))
  }

  function alConfirmar(listo) {
    const esIngreso = elegido.tipo === 'ingreso'
    cerrar()
    mostrarAviso({ mensaje: esIngreso ? 'Marcado como cobrado' : 'Marcado como pagado' })
    listo
      .then(() => setVersion((v) => v + 1))
      .catch((e) => mostrarAviso({ mensaje: `No se pudo guardar: ${e.message}`, error: true }))
  }

  return (
    <section>
      <header className="pantalla-header">
        <h1>Agenda</h1>
      </header>

      {pendientes !== null && (
        <Proyeccion saldos={saldos} problema={problemaSaldo} pendientes={conResumenes} hoy={hoy} />
      )}

      {/* Pestañas: cada sección a un toque. Avisan con "!" si hay algo urgente. */}
      <Segmentado
        className="ancho-completo pestanas-agenda"
        etiqueta="Sección de la agenda"
        valor={ver}
        onCambiar={cambiarPestana}
        opciones={[
          { valor: 'pagar', texto: <>A pagar{vencidoPagar && <span className="marca-pestana peligro"> !</span>}</> },
          { valor: 'cobrar', texto: <>A cobrar{vencidoCobrar && <span className="marca-pestana peligro"> !</span>}</> },
          {
            valor: 'tarjetas',
            texto: <>Tarjetas{tarjetasSinFechas && <span className="marca-pestana alerta"> !</span>}</>,
          },
        ]}
      />

      {ver === 'pagar' && (
        <>
          {aPagar.length > 0 && (
            <div className="seccion-titulo">
              <span className="texto-suave">Total agendado</span>
              <span className="seccion-total alerta">{totalTexto(aPagar, totalAPagar)}</span>
            </div>
          )}
          {pendientes === null ? (
            <p className="texto-suave">Cargando…</p>
          ) : aPagar.length === 0 ? (
            <p className="lista-vacia">
              No tenés pagos agendados. Para agendar uno, prendé “Lo pago más adelante” al cargarlo.
            </p>
          ) : (
            <ListaPorMes
              movs={aPagar}
              tipo="pagar"
              hoy={hoy}
              categoriasPorId={categoriasPorId}
              onTocar={tocarItem}
              sumar={totalAPagar}
            />
          )}
        </>
      )}

      {ver === 'cobrar' && (
        <>
          {aCobrar.length > 0 && (
            <div className="seccion-titulo">
              <span className="texto-suave">Total agendado</span>
              <span className="seccion-total positivo">{totalTexto(aCobrar, totalACobrar)}</span>
            </div>
          )}
          {pendientes === null ? (
            <p className="texto-suave">Cargando…</p>
          ) : aCobrar.length === 0 ? (
            <p className="lista-vacia">
              No tenés cobros agendados. Para agendar uno, prendé “Lo cobro más adelante” al cargarlo.
            </p>
          ) : (
            <ListaPorMes
              movs={aCobrar}
              tipo="cobrar"
              hoy={hoy}
              categoriasPorId={categoriasPorId}
              onTocar={setElegido}
              sumar={totalACobrar}
            />
          )}
        </>
      )}

      {ver === 'tarjetas' && (
        <TarjetasAgenda
          tarjetas={tarjetas}
          periodos={periodos}
          movimientos={compras}
          hoy={hoy}
          onCargarFechas={(medio) => setResumen({ medio, periodo: null, datos: null })}
          resumenes={resumenes}
          onVerPeriodo={(medio, periodo, datos, pendiente) => setResumen({ medio, periodo, datos, pendiente })}
        />
      )}

      <BottomSheet
        abierto={Boolean(pagando)}
        onCerrar={() => setPagando(null)}
        titulo={pagando ? `Pagar ${pagando.medio.nombre} · vence el ${fechaCortaVto(pagando.fechaVto)}` : ''}
      >
        {pagando && (
          <PagarResumen
            key={pagando.id}
            item={pagando}
            onListo={alPagar}
            onYaPagado={() => yaEstabaPagado(pagando)}
            onRevisarCompras={() => {
              const { medio, periodo } = pagando
              setPagando(null)
              setResumen({ medio, periodo, datos: datosDe(medio, periodo) })
            }}
          />
        )}
      </BottomSheet>

      <BottomSheet
        abierto={Boolean(resumen)}
        onCerrar={() => setResumen(null)}
        titulo={
          !resumen
            ? ''
            : resumen.periodo
              ? `${resumen.medio.nombre} · vence el ${resumen.periodo.vto.toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric' })}`
              : `Fechas de ${resumen.medio.nombre}`
        }
      >
        {resumen && (
          <DetallePeriodo
            key={`${resumen.medio.id}-${resumen.periodo?.clave ?? 'nuevo'}`}
            medio={resumen.medio}
            periodo={resumen.periodo}
            datos={resumen.periodo ? (resumen.datos ?? datosDe(resumen.medio, resumen.periodo)) : null}
            categoriasPorId={categoriasPorId}
            pendiente={
              resumen.periodo
                ? (resumenes.find((r) => r.periodo.clave === resumen.periodo.clave) ?? resumen.pendiente ?? null)
                : null
            }
            onPagar={(item) => {
              setResumen(null)
              setPagando(item)
            }}
            onListo={() => setResumen(null)}
          />
        )}
      </BottomSheet>

      <BottomSheet
        abierto={Boolean(elegido)}
        onCerrar={cerrar}
        titulo={
          editando ? 'Editar movimiento' : elegido?.tipo === 'ingreso' ? 'Marcar como cobrado' : 'Marcar como pagado'
        }
      >
        {elegido && editando && <FormularioMovimiento original={elegido} onGuardado={alEditar} />}
        {elegido && !editando && (
          <MarcarPagado
            mov={elegido}
            onListo={alConfirmar}
            onEditar={() => setEditando(true)}
            onBorrar={() => {
              cerrar()
              borrarMov(elegido)
            }}
          />
        )}
      </BottomSheet>
    </section>
  )
}
