import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import BottomSheet from '../components/BottomSheet.jsx'
import DetallePeriodo from '../components/DetallePeriodo.jsx'
import FormularioMovimiento from '../components/FormularioMovimiento.jsx'
import MarcarPagado from '../components/MarcarPagado.jsx'
import { Segmentado } from '../components/Opciones.jsx'
import TarjetasAgenda from '../components/TarjetasAgenda.jsx'
import ConfirmarResumen from '../components/ConfirmarResumen.jsx'
import { useAvisos } from '../context/useAvisos.js'
import { useDatos } from '../context/useDatos.js'
import { grupoDeVencimiento, totalACobrar, totalAPagar } from '../services/calculos.js'
import {
  dejarDeRepetir,
  deshacerPagoFijo,
  escucharPendientes,
  marcarResumenPagadoAntes,
  obtenerSaldos,
  omitirVencimientos,
} from '../services/gastosService.js'
import { agruparSemanales, vencidosDelFijo } from '../services/fijos.js'
import { fechaCorta, formatearMoneda } from '../services/formato.js'
import { useFijos } from '../hooks/useFijos.js'
import PagarFijo from '../components/PagarFijo.jsx'
import { comprasPorPeriodo, conAnteriores, faltanFechasTarjeta, necesitaConfirmar } from '../services/tarjetas.js'
import { useHoy } from '../hooks/useHoy.js'
import { useResumenes } from '../hooks/useResumenes.js'
import PagarResumen from '../components/PagarResumen.jsx'
import ListaPorMes from '../components/ListaPorMes.jsx'
import { totalTexto } from '../services/presentacion.js'
import Proyeccion from '../components/Proyeccion.jsx'
import { useBorrarMovimiento } from '../hooks/useBorrarMovimiento.js'

// Ordenados por vencimiento: lo más urgente (o ya vencido) primero.
const porVencimiento = (a, b) => a.fechaVto - b.fechaVto

const fechaCortaVto = (f) => f.toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric' })

// ¿Hay algo vencido (pagos) o atrasado (cobros)? Para marcar la pestaña con "!".
function hayVencido(pendientes, hoy, tipo) {
  return (pendientes ?? []).some(
    (m) => (tipo === 'cobrar') === (m.tipo === 'ingreso') && grupoDeVencimiento(m.fechaVto, hoy) === 'vencido',
  )
}

// "Agenda": lo agendado para pagar y para cobrar (y, con el PR de tarjetas, los
// resúmenes). Tocar uno abre "Marcar como pagado/cobrado".
export default function Agenda() {
  const { uid, categorias, periodos, perfil } = useDatos()
  const sinSaldo = perfil.cargoSaldo === false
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
  // Gastos e ingresos fijos: los vencimientos sin pagar, calculados de cada ficha.
  const { pendientes: fijosPendientes, cargando: cargandoFijos } = useFijos(hoy)
  const [fijoElegido, setFijoElegido] = useState(null) // un vencimiento de un fijo, para pagarlo
  const [semanas, setSemanas] = useState(null) // un fijo semanal agrupado: elegir cuál
  // Panel de un período ({ medio, periodo, datos }; sin periodo = cargar fechas)
  // y panel para pagar un resumen (el item de "A pagar").
  const [resumen, setResumen] = useState(null)
  const [pagando, setPagando] = useState(null)
  const [confirmando, setConfirmando] = useState(null) // resumen que se confirma con el que llega
  // Después de confirmar, el panel sigue con el pago de ese resumen (no corta
  // el flujo). Se guarda el id y no el item: así se usa el item actualizado,
  // con las diferencias que se acaban de cargar.
  const [pagarTrasConfirmar, setPagarTrasConfirmar] = useState(null)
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

  // Lo agendado más los resúmenes de tarjeta (un pago más, en el mes en que vence)
  // y los vencimientos de los fijos.
  const conResumenes = useMemo(
    () => [...(pendientes ?? []), ...resumenes, ...fijosPendientes],
    [pendientes, resumenes, fijosPendientes],
  )
  // Avisos en las pestañas: algo vencido o atrasado, o tarjetas sin fechas.
  const vencidoPagar = hayVencido(conResumenes, hoy, 'pagar')
  const vencidoCobrar = hayVencido(conResumenes, hoy, 'cobrar')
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
  // Tocar un item: lo agendado, en el panel de siempre. Un resumen cerrado sin
  // confirmar se confirma primero (PR #18); si no, se paga (junto con el saldo
  // anterior sin pagar, si hay).
  function tocarItem(item) {
    if (item.agrupado) return setSemanas(item)
    if (item.esFijo) return setFijoElegido(item)
    if (!item.esResumen) return setElegido(item)
    if (necesitaConfirmar(item)) return setConfirmando(item)
    setPagando(conAnteriores(item))
  }

  // Desde "Vence pronto" del Inicio (?abrir=id): abre ese pago apenas están los
  // datos y saca el parámetro, así no se vuelve a abrir al recargar.
  const abrir = params.get('abrir')
  const datosListos = pendientes !== null && compras !== null && !cargandoFijos
  useEffect(() => {
    if (!abrir || !datosListos) return
    const item = conResumenes.find((m) => m.id === abrir)
    // Acá el efecto sí corresponde: la orden viene de la dirección, no de un toque.
    // oxlint-disable-next-line react/set-state-in-effect
    if (item) tocarItem(item)
    setParams({ ver }, { replace: true })
  }, [abrir, datosListos, conResumenes, ver, setParams])

  function alConfirmarResumen(listo) {
    // Un resumen viejo (de "Ver resúmenes anteriores", más de 5 meses) no está
    // en la lista que se actualiza sola: para ese se usa el mismo item.
    const enLista = resumenes?.some((r) => r.id === confirmando.id)
    setPagarTrasConfirmar({ id: confirmando.id, respaldo: enLista ? null : confirmando })
    setConfirmando(null)
    mostrarAviso({ mensaje: 'Total confirmado.' })
    listo.catch((e) => {
      setPagarTrasConfirmar(null)
      mostrarAviso({ mensaje: `No se pudo confirmar: ${e.message}`, error: true })
    })
  }

  // El resumen recién confirmado, tal como está ahora (si ya no falta nada, no hay nada que pagar).
  const recienConfirmado = pagarTrasConfirmar
    ? (resumenes?.find((r) => r.id === pagarTrasConfirmar.id) ?? pagarTrasConfirmar.respaldo)
    : null
  const paraPagar = pagando ?? (recienConfirmado ? conAnteriores(recienConfirmado) : null)
  const cerrarPago = () => {
    setPagando(null)
    setPagarTrasConfirmar(null)
  }

  // Compras de un período (para el panel del resumen).
  const datosDe = (medio, periodo) => comprasPorPeriodo([periodo], compras ?? [], medio.id)[periodo.clave]

  function alPagar(listo) {
    cerrarPago()
    mostrarAviso({ mensaje: 'Resumen pagado' })
    listo
      .then(() => setVersion((v) => v + 1))
      .catch((e) => mostrarAviso({ mensaje: `No se pudo guardar el pago: ${e.message}`, error: true }))
  }

  function yaEstabaPagado(item) {
    cerrarPago()
    setResumen(null)
    const falla = (e) => mostrarAviso({ mensaje: `No se pudo guardar: ${e.message}`, error: true })
    marcarResumenPagadoAntes(uid, item.periodo).catch(falla)
    mostrarAviso({
      mensaje: 'Marcado como pagado',
      accion: { texto: 'Deshacer', alTocar: () => marcarResumenPagadoAntes(uid, item.periodo, false).catch(falla) },
    })
  }
  const aCobrar = useMemo(() => conResumenes.filter((m) => m.tipo === 'ingreso').sort(porVencimiento), [conResumenes])
  // Los fijos semanales van en un solo renglón por mes ("Inglés · 4 veces").
  const grupoDe = useCallback((m) => grupoDeVencimiento(m.fechaVto, hoy), [hoy])
  const filasPagar = useMemo(() => agruparSemanales(aPagar, grupoDe), [aPagar, grupoDe])
  const filasCobrar = useMemo(() => agruparSemanales(aCobrar, grupoDe), [aCobrar, grupoDe])

  // ----- Fijos -----
  const falla = (e) => mostrarAviso({ mensaje: `No se pudo guardar: ${e.message}`, error: true })
  const cerrarFijo = () => setFijoElegido(null)

  function alPagarFijo({ ids, listo, montosAntes, cantidad }) {
    const { fijo, tipo } = fijoElegido
    cerrarFijo()
    const esIngreso = tipo === 'ingreso'
    mostrarAviso({
      mensaje:
        cantidad > 1
          ? `${cantidad} ${esIngreso ? 'cobros' : 'pagos'} registrados`
          : esIngreso
            ? 'Marcado como cobrado'
            : 'Marcado como pagado',
      accion: {
        texto: 'Deshacer',
        alTocar: () => {
          deshacerPagoFijo(uid, { ids, fijo, montosAntes }).catch(falla)
          mostrarAviso({ mensaje: 'Listo, lo volvimos atrás.' })
        },
      },
    })
    listo.then(() => setVersion((v) => v + 1)).catch(falla)
  }

  function alOmitir(claves) {
    const { fijo } = fijoElegido
    cerrarFijo()
    omitirVencimientos(uid, fijo.id, claves).catch(falla)
    mostrarAviso({
      mensaje: claves.length === 1 ? 'Listo, ese no va' : `Listo, sacamos ${claves.length} vencidos`,
      accion: { texto: 'Deshacer', alTocar: () => omitirVencimientos(uid, fijo.id, claves, true).catch(falla) },
    })
  }

  // "Dejar de repetir" desde este vencimiento. Si es el primero, el fijo no
  // llegó a usarse: se borra la ficha.
  function alTerminar() {
    const { fijo, fechaVto } = fijoElegido
    cerrarFijo()
    const { borrado, listo, deshacer } = dejarDeRepetir(uid, fijo, fechaVto)
    listo.catch(falla)
    mostrarAviso({
      mensaje: borrado ? 'Fijo borrado' : `Deja de repetirse desde el ${fechaCorta(fechaVto)}`,
      accion: { texto: 'Deshacer', alTocar: () => deshacer().catch(falla) },
    })
  }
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
        <Proyeccion
          saldos={sinSaldo ? null : saldos}
          sinSaldo={sinSaldo}
          problema={problemaSaldo}
          pendientes={conResumenes}
          hoy={hoy}
        />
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
              No tenés pagos agendados. Al cargar un gasto, prendé “Agendar gasto futuro” para uno que no se repite o
              “¿Estás creando un gasto fijo?” para uno que sí (alquiler, luz).
            </p>
          ) : (
            <ListaPorMes
              movs={filasPagar}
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
              No tenés cobros agendados. Al cargar un ingreso, prendé “Agendar cobro futuro” para uno que no se repite o
              “¿Estás creando un ingreso fijo?” para uno que sí (el sueldo).
            </p>
          ) : (
            <ListaPorMes
              movs={filasCobrar}
              tipo="cobrar"
              hoy={hoy}
              categoriasPorId={categoriasPorId}
              onTocar={tocarItem}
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
        abierto={Boolean(paraPagar)}
        onCerrar={cerrarPago}
        titulo={paraPagar ? `Pagar ${paraPagar.medio.nombre} · vence el ${fechaCortaVto(paraPagar.fechaVto)}` : ''}
      >
        {paraPagar && (
          <PagarResumen
            // Si cambia lo que falta (por ejemplo, recién se cargó una diferencia
            // al confirmar), el formulario arranca de nuevo con los montos nuevos.
            key={`${paraPagar.id}-${paraPagar.montos.ARS}-${paraPagar.montos.USD}`}
            item={paraPagar}
            onListo={alPagar}
            onYaPagado={() => yaEstabaPagado(paraPagar)}
            onRevisarCompras={() => {
              const { medio, periodo } = paraPagar
              cerrarPago()
              setResumen({ medio, periodo, datos: datosDe(medio, periodo) })
            }}
          />
        )}
      </BottomSheet>

      <BottomSheet
        abierto={Boolean(confirmando)}
        onCerrar={() => setConfirmando(null)}
        titulo={
          confirmando ? `Confirmar ${confirmando.medio.nombre} · vence el ${fechaCortaVto(confirmando.fechaVto)}` : ''
        }
      >
        {confirmando && (
          <ConfirmarResumen
            key={confirmando.id}
            item={confirmando}
            onListo={alConfirmarResumen}
            onRevisarCompras={() => {
              const { medio, periodo } = confirmando
              setConfirmando(null)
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
            onConfirmar={(item) => {
              setResumen(null)
              setConfirmando(item)
            }}
            onYaPagado={yaEstabaPagado}
            onListo={() => setResumen(null)}
          />
        )}
      </BottomSheet>

      <BottomSheet
        abierto={Boolean(fijoElegido)}
        onCerrar={cerrarFijo}
        titulo={fijoElegido?.tipo === 'ingreso' ? 'Cobrar ingreso fijo' : 'Pagar gasto fijo'}
      >
        {fijoElegido && (
          <PagarFijo
            key={fijoElegido.id}
            item={fijoElegido}
            vencidos={vencidosDelFijo(fijosPendientes, fijoElegido.fijo.id, hoy)}
            onPagado={alPagarFijo}
            onOmitir={alOmitir}
            onTerminar={alTerminar}
          />
        )}
      </BottomSheet>

      {/* Un fijo semanal agrupado: primero se elige cuál de las semanas. */}
      <BottomSheet abierto={Boolean(semanas)} onCerrar={() => setSemanas(null)} titulo="¿Cuál de las semanas?">
        {semanas && (
          <div className="lista-ocurrencias">
            {semanas.ocurrencias.map((o) => (
              <button
                key={o.id}
                type="button"
                className="boton-secundario"
                onClick={() => {
                  setSemanas(null)
                  setFijoElegido(o)
                }}
              >
                {o.fechaVto < new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()) ? '! ' : ''}El{' '}
                {fechaCorta(o.fechaVto)} · {formatearMoneda(o.monto, o.moneda)}
              </button>
            ))}
          </div>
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
