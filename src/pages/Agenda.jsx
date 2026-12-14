import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import BottomSheet from '../components/BottomSheet.jsx'
import DetallePeriodo from '../components/DetallePeriodo.jsx'
import FilaPendiente from '../components/FilaPendiente.jsx'
import FormularioMovimiento from '../components/FormularioMovimiento.jsx'
import MarcarPagado from '../components/MarcarPagado.jsx'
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
import { escucharMovimientos, escucharPendientes, obtenerSaldos } from '../services/gastosService.js'

// Total de una sección por moneda: "$ 45.000 · US$ 20" (los dólares solo si hay).
function totalTexto(movs, sumar) {
  const ars = sumar(movs, 'ARS')
  const usd = sumar(movs, 'USD')
  return [formatearMoneda(ars, 'ARS'), usd ? formatearMoneda(usd, 'USD') : null].filter(Boolean).join(' · ')
}

// Ordenados por vencimiento: lo más urgente (o ya vencido) primero.
const porVencimiento = (a, b) => a.fechaVto - b.fechaVto

// Primera palabra de "Diciembre 2026".
const soloMes = (fecha) => nombreMes(fecha).split(' ')[0]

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

  return (
    <div className="tarjeta-dato proyeccion">
      <span className="etiqueta">Cómo llegás a fin de {siguiente.toLowerCase()}</span>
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
              <dd className={cuenta.resultado < 0 ? 'negativo' : 'positivo'}>{plataDe(cuenta.resultado, moneda)}</dd>
            </div>
          </dl>
        ))
      )}
      {sinCobros && (
        <p className="campo-ayuda">
          No tenés cobros agendados en {siguiente.toLowerCase()}. Si cobrás un sueldo, agendalo para que esta cuenta sea
          real.
        </p>
      )}
    </div>
  )
}

// "Agenda": lo agendado para pagar y para cobrar (y, con el PR de tarjetas, los
// resúmenes). Tocar uno abre "Marcar como pagado/cobrado".
export default function Agenda() {
  const { uid, categorias, mediosPago, periodos } = useDatos()
  const location = useLocation()
  const refTarjetas = useRef(null)
  const { mostrarAviso } = useAvisos()
  const [pendientes, setPendientes] = useState(null) // null = cargando
  const [elegido, setElegido] = useState(null)
  const [editando, setEditando] = useState(false) // en el panel: marcar como pagado o editar
  const [hoy] = useState(() => new Date())
  // Tarjetas: compras de los últimos meses (para armar el total de cada resumen)
  // y el panel de un resumen ({ medio, periodo, datos }; sin periodo = cargar fechas).
  const [compras, setCompras] = useState(null)
  const [resumen, setResumen] = useState(null)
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

  // Movimientos de los últimos 3 meses: las compras con tarjeta de los
  // resúmenes que se muestran.
  useEffect(() => {
    if (!uid) return
    return escucharMovimientos(
      uid,
      { desde: sumarMeses(inicioDeMes(hoy), -3), hasta: sumarMeses(inicioDeMes(hoy), 1) },
      setCompras,
      (e) => console.error(e),
    )
  }, [uid, hoy])

  // Llegar con "#tarjetas" (desde el aviso del inicio o desde Ajustes) lleva a esa sección.
  useEffect(() => {
    if (location.hash === '#tarjetas') refTarjetas.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [location.hash])

  const tarjetas = useMemo(() => mediosPago.filter((m) => m.tipo === 'credito' && !m.archivado), [mediosPago])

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
  const aPagar = useMemo(
    () => (pendientes ?? []).filter((m) => m.tipo !== 'ingreso').sort(porVencimiento),
    [pendientes],
  )
  const aCobrar = useMemo(
    () => (pendientes ?? []).filter((m) => m.tipo === 'ingreso').sort(porVencimiento),
    [pendientes],
  )
  const cerrar = useCallback(() => {
    setElegido(null)
    setEditando(false)
  }, [])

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

      {pendientes !== null && <Proyeccion saldos={saldos} problema={problemaSaldo} pendientes={pendientes} hoy={hoy} />}

      <div className="seccion-titulo">
        <h2 className="subtitulo">A pagar</h2>
        {aPagar.length > 0 && <span className="seccion-total alerta">{totalTexto(aPagar, totalAPagar)}</span>}
      </div>
      {pendientes === null ? (
        <p className="texto-suave">Cargando…</p>
      ) : aPagar.length === 0 ? (
        <p className="texto-suave">
          No tenés pagos agendados. Para agendar uno, prendé “Lo pago más adelante” al cargarlo.
        </p>
      ) : (
        <ListaPorMes
          movs={aPagar}
          tipo="pagar"
          hoy={hoy}
          categoriasPorId={categoriasPorId}
          onTocar={setElegido}
          sumar={totalAPagar}
        />
      )}

      <div className="seccion-titulo">
        <h2 className="subtitulo">A cobrar</h2>
        {aCobrar.length > 0 && <span className="seccion-total positivo">{totalTexto(aCobrar, totalACobrar)}</span>}
      </div>
      {pendientes !== null && aCobrar.length === 0 ? (
        <p className="texto-suave">No tenés cobros agendados.</p>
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

      <h2 className="subtitulo" id="tarjetas" ref={refTarjetas}>
        Tarjetas
      </h2>
      <TarjetasAgenda
        tarjetas={tarjetas}
        periodos={periodos}
        movimientos={compras}
        hoy={hoy}
        onCargarFechas={(medio) => setResumen({ medio, periodo: null, datos: null })}
        onVerPeriodo={(medio, periodo, datos) => setResumen({ medio, periodo, datos })}
      />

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
            datos={resumen.datos}
            categoriasPorId={categoriasPorId}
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
          <MarcarPagado mov={elegido} onListo={alConfirmar} onEditar={() => setEditando(true)} />
        )}
      </BottomSheet>
    </section>
  )
}
