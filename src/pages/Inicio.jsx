// Pantalla de inicio: lo que vence pronto (si hay algo), cuánta plata tenés, cuánto gastaste este mes, qué falta
// pagar y en qué se fue.
//
// De dónde sale cada número:
// - Disponible: el servidor suma el impactoSaldo de TODOS tus movimientos
//   (obtenerSaldos). Se vuelve a pedir cada vez que el servidor confirma un cambio.
// - "En qué gastaste" y su total (gastado): los movimientos de este mes, en vivo.
// - A pagar | A cobrar: lo agendado, separado por mes (vencido, este mes y el
//   que viene; cada fila aparece solo si tiene algo, salvo el mes actual).
// - Te queda libre: disponible − vencido − lo que vence este mes. Lo del mes que
//   viene no resta todavía y los cobros futuros no suman.
import { useEffect, useMemo, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { IconOjo, IconOjoTachado } from '../components/Icons.jsx'
import { BotonInfo, Segmentado } from '../components/Opciones.jsx'
import PrimerosPasos from '../components/PrimerosPasos.jsx'
import VencePronto from '../components/VencePronto.jsx'
import { useDatos } from '../context/useDatos.js'
import {
  calcularLibre,
  grupoDeVencimiento,
  pendientesPorMes,
  totalComprasCredito,
  totalesPorMoneda,
} from '../services/calculos.js'
import { formatearMoneda, nombreMes, sumarMeses } from '../services/formato.js'
import { escucharMovimientos, escucharPendientes, obtenerSaldos } from '../services/gastosService.js'
import { resumenPorCategoria } from '../services/presentacion.js'
import { faltanFechasTarjeta } from '../services/tarjetas.js'
import { useHoy } from '../hooks/useHoy.js'
import { useResumenes } from '../hooks/useResumenes.js'
import { useFijos } from '../hooks/useFijos.js'

const VACIO = []

// "Ocultar montos" se recuerda en este dispositivo (no en la cuenta).
// localStorage puede fallar (modo privado, permisos): en ese caso no se recuerda.
const CLAVE_OCULTAR = 'gestion-gastos:ocultarMontos'
function leerOcultar() {
  try {
    return localStorage.getItem(CLAVE_OCULTAR) === '1'
  } catch {
    return false
  }
}
function guardarOcultar(valor) {
  try {
    localStorage.setItem(CLAVE_OCULTAR, valor ? '1' : '0')
  } catch {
    // sin almacenamiento: queda solo para esta visita
  }
}

// Primera palabra de "Diciembre 2026".
const soloMes = (fecha) => nombreMes(fecha).split(' ')[0]

// Card "A pagar" o "A cobrar". El mes actual va siempre (es la referencia).
// Las filas de vencido/atrasado y del mes siguiente aparecen si alguna de las
// DOS cards tiene algo (`filas`): así quedan alineadas y de la misma altura.
// En la card que no tiene nada en esa fila, se ve apagada y sin "!".
function CardPorMes({ titulo, grupos, tipo, mes, plata, filas }) {
  const textoVencido = tipo === 'pagar' ? 'Vencido' : 'Atrasado'
  const sinVencido = tipo === 'pagar' ? 'Sin vencidos' : 'Sin atrasados'
  return (
    <Link to={`/agenda?ver=${tipo}`} className="tarjeta-dato tarjeta-enlace por-mes">
      <span className="etiqueta">{titulo}</span>
      {filas.vencido &&
        (grupos.vencido > 0 ? (
          <span className="fila-mes vencida">
            <span>! {textoVencido}</span>
            <span>{plata(grupos.vencido)}</span>
          </span>
        ) : (
          <span className="fila-mes vencida apagada">
            <span>{sinVencido}</span>
          </span>
        ))}
      <span className="mes-actual">{soloMes(mes)}</span>
      <span className={`valor ${tipo === 'pagar' ? 'alerta' : 'positivo'}`}>{plata(grupos.actual)}</span>
      {filas.siguiente && (
        <span className={`fila-mes ${grupos.siguiente > 0 ? '' : 'apagada'}`}>
          <span>{soloMes(sumarMeses(mes, 1))}</span>
          <span>{plata(grupos.siguiente)}</span>
        </span>
      )}
    </Link>
  )
}

export default function Inicio() {
  const { uid, categorias, mediosPago, periodos, perfil, cargando } = useDatos()
  const { abrirCarga } = useOutletContext()
  // Cuenta nueva que todavía no cargó su saldo: cualquier disponible sería inventado.
  const sinSaldo = perfil.cargoSaldo === false
  const conPasos = perfil.primerosPasos === true && !cargando
  // `hoy` cambia solo cuando cambia el día (ver useHoy) y `mes` solo cuando
  // cambia el mes: son dependencias de los listeners, no pueden cambiar en cada render.
  const hoy = useHoy()
  const anio = hoy.getFullYear()
  const numeroMes = hoy.getMonth()
  const mes = useMemo(() => new Date(anio, numeroMes, 1), [anio, numeroMes])
  const [moneda, setMoneda] = useState(() => (perfil.ultimaCarga?.moneda === 'USD' ? 'USD' : 'ARS'))

  const [movimientos, setMovimientos] = useState(null) // null = cargando
  const [pendientes, setPendientes] = useState(VACIO)
  const [saldos, setSaldos] = useState(null) // { ARS, USD } o null mientras carga
  // Si falla el cálculo del saldo: 'sinConexion' o 'error' (otro motivo, ver la consola).
  const [problemaSaldo, setProblemaSaldo] = useState(null)
  // Sube cada vez que el servidor confirma un cambio: es la señal para pedir el saldo de nuevo.
  const [version, setVersion] = useState(0)
  const [error, setError] = useState('')
  // Qué explicación "i" está abierta: null | 'disponible' | 'libre'
  const [info, setInfo] = useState(null)
  const alternarInfo = (cual) => (abrir) => setInfo(abrir ? cual : null)
  // Ojo: oculta todos los montos del inicio; quedan visibles solo los porcentajes.
  const [oculto, setOculto] = useState(leerOcultar)
  function alternarOculto() {
    setOculto((antes) => {
      guardarOcultar(!antes)
      return !antes
    })
  }

  // Movimientos del mes, en vivo.
  useEffect(() => {
    if (!uid) return
    const alFallar = (e) => {
      console.error(e)
      setError('No se pudieron cargar tus movimientos. Revisá tu conexión.')
    }
    const dejarMes = escucharMovimientos(
      uid,
      { desde: mes, hasta: sumarMeses(mes, 1) },
      (movs, { confirmado }) => {
        setMovimientos(movs)
        if (confirmado) setVersion((v) => v + 1)
      },
      alFallar,
    )
    const dejarPendientes = escucharPendientes(uid, setPendientes, alFallar)
    return () => {
      dejarMes()
      dejarPendientes()
    }
  }, [uid, mes])

  // Al volver a la app (por ejemplo, después de cargar algo desde otro
  // dispositivo), pedimos el saldo de nuevo: puede haber cambiado algo que no
  // es de este mes y que los listeners de esta pantalla no ven.
  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState === 'visible') setVersion((v) => v + 1)
    }
    document.addEventListener('visibilitychange', alVolver)
    return () => document.removeEventListener('visibilitychange', alVolver)
  }, [])

  // Saldo: se pide al servidor cada vez que cambia `version`.
  useEffect(() => {
    if (!uid || version === 0) return
    let vigente = true // si llega una respuesta vieja después de una nueva, la ignoramos
    obtenerSaldos(uid)
      .then((s) => {
        if (!vigente) return
        setSaldos(s)
        setProblemaSaldo(null)
      })
      .catch((e) => {
        console.error(e)
        // 'unavailable' = no hay conexión con el servidor. Cualquier otro código
        // es otro problema (por ejemplo, falta un índice: la consola trae el enlace).
        if (vigente) setProblemaSaldo(e.code === 'unavailable' ? 'sinConexion' : 'error')
      })
    return () => {
      vigente = false
    }
  }, [uid, version])

  const categoriasPorId = useMemo(() => Object.fromEntries(categorias.map((c) => [c.id, c])), [categorias])
  const delMes = movimientos ?? VACIO
  const gastado = useMemo(() => totalesPorMoneda(delMes)[moneda].gastos, [delMes, moneda])
  const conTarjeta = useMemo(() => totalComprasCredito(delMes, mediosPago, moneda), [delMes, mediosPago, moneda])
  // Los resúmenes de tarjeta cuentan como un pago más, en el mes en que vencen.
  const { resumenes } = useResumenes(hoy)
  // Y los gastos e ingresos fijos, cada uno en el mes en que vence.
  const { pendientes: fijosPendientes } = useFijos(hoy)
  const conResumenes = useMemo(
    () => [...pendientes, ...resumenes, ...fijosPendientes],
    [pendientes, resumenes, fijosPendientes],
  )
  const porMes = useMemo(() => pendientesPorMes(conResumenes, moneda, hoy), [conResumenes, moneda, hoy])
  // Parte de tarjetas en lo que vence el mes que viene y después: no restan del
  // libre, pero el "i" lo informa con números.
  const tarjetasDe = (grupo) =>
    resumenes
      .filter((r) => grupoDeVencimiento(r.fechaVto, hoy) === grupo)
      .reduce((suma, r) => suma + (r.montos[moneda] ?? 0), 0)
  const tarjetasSiguiente = tarjetasDe('siguiente')
  const tarjetasMasAdelante = tarjetasDe('masAdelante')
  const porCategoria = useMemo(
    () => resumenPorCategoria(delMes, moneda, categoriasPorId),
    [delMes, moneda, categoriasPorId],
  )
  const saldo = sinSaldo ? null : (saldos?.[moneda] ?? null)
  const libre = saldo === null ? null : calcularLibre(saldo, porMes.aPagar)
  // Filas que se muestran en las dos cards (si alguna tiene algo en esa fila).
  const filas = {
    vencido: porMes.aPagar.vencido > 0 || porMes.aCobrar.vencido > 0,
    siguiente: porMes.aPagar.siguiente > 0 || porMes.aCobrar.siguiente > 0,
  }
  const tarjetasSinFechas = mediosPago.filter((m) => !m.archivado && faltanFechasTarjeta(m, periodos))

  const plata = (monto) =>
    monto === null ? '—' : oculto ? `${moneda === 'USD' ? 'US$' : '$'} ••••` : formatearMoneda(monto, moneda)

  return (
    <section>
      <header className="pantalla-header">
        <h1>{nombreMes(mes)}</h1>
        <Segmentado
          etiqueta="Moneda"
          valor={moneda}
          onCambiar={setMoneda}
          opciones={[
            { valor: 'ARS', texto: 'ARS' },
            { valor: 'USD', texto: 'USD' },
          ]}
        />
      </header>

      {error && (
        <p className="aviso" role="alert">
          {error}
        </p>
      )}

      {conPasos && <PrimerosPasos onCargar={abrirCarga} />}

      {/* Con "Poné la app al día" a la vista sobra: es uno de los pasos. */}
      {!conPasos && tarjetasSinFechas.length > 0 && (
        <Link to="/agenda?ver=tarjetas" className="aviso aviso-enlace">
          !{' '}
          {tarjetasSinFechas.length === 1
            ? `A tu tarjeta ${tarjetasSinFechas[0].nombre} le faltan las fechas del resumen.`
            : `A ${tarjetasSinFechas.length} tarjetas les faltan las fechas del resumen.`}{' '}
          <strong>Cargalas ›</strong>
        </Link>
      )}

      <VencePronto items={conResumenes} hoy={hoy} categoriasPorId={categoriasPorId} oculto={oculto} />

      <div className="tarjeta-dato destacada">
        <div className="tarjeta-encabezado">
          <span className="etiqueta">Disponible</span>
          <div className="tarjeta-botones">
            <button
              type="button"
              className={`boton-ojo ${oculto ? 'activo' : ''}`}
              aria-pressed={oculto}
              aria-label={oculto ? 'Mostrar los montos' : 'Ocultar los montos'}
              title={oculto ? 'Mostrar los montos' : 'Ocultar los montos'}
              onClick={alternarOculto}
            >
              {oculto ? <IconOjoTachado /> : <IconOjo />}
            </button>
            <BotonInfo
              abierto={info === 'disponible'}
              onCambiar={alternarInfo('disponible')}
              etiqueta="Cómo se calcula el disponible"
            />
          </div>
        </div>
        {sinSaldo ? (
          <>
            <span className="texto-suave">Todavía no cargaste cuánta plata tenés.</span>
            <Link to="/ajustes/saldo" className="boton-secundario acento">
              Cargar mi saldo
            </Link>
          </>
        ) : (
          <span className={`valor grande ${saldo !== null && saldo < 0 ? 'negativo' : ''}`}>{plata(saldo)}</span>
        )}
        {!sinSaldo && problemaSaldo && (
          <span className="etiqueta">
            {problemaSaldo === 'error'
              ? 'No pudimos calcular el saldo. Probá de nuevo en un rato.'
              : saldo === null
                ? 'Sin conexión: el saldo se calcula cuando vuelvas a tener internet.'
                : 'Sin conexión: es el último saldo que pudimos calcular.'}
          </span>
        )}
        {info === 'disponible' && (
          <div className="info-texto">
            <p>Este saldo se calcula a partir de lo que cobraste y los ajustes de saldo, menos lo que ya has pagado.</p>
            <p>
              Lo agendado no cuenta hasta que lo marcás como pagado o cobrado. Y las compras con tarjeta se descuentan
              cuando pagás el resumen
              {conTarjeta > 0 && (
                <>
                  {' '}
                  (Por ejemplo: este mes compraste <span className="sin-corte">{plata(conTarjeta)}</span> con tarjeta)
                </>
              )}
              .
            </p>
            <p>
              ¿No coincide? Podés ajustarlo en <Link to="/ajustes/saldo">Ajustes → Ajustar saldo</Link>.
            </p>
          </div>
        )}
      </div>

      {/* Lo que sale y lo que entra, lado a lado y por mes. Las dos llevan a la Agenda. */}
      <div className="grilla-2">
        <CardPorMes titulo="A pagar" grupos={porMes.aPagar} tipo="pagar" mes={mes} plata={plata} filas={filas} />
        <CardPorMes titulo="A cobrar" grupos={porMes.aCobrar} tipo="cobrar" mes={mes} plata={plata} filas={filas} />
      </div>

      <div className="tarjeta-dato libre">
        <div className="tarjeta-encabezado">
          <span className="etiqueta">Te queda libre</span>
          <BotonInfo abierto={info === 'libre'} onCambiar={alternarInfo('libre')} etiqueta="Cómo se calcula lo libre" />
        </div>
        <span className={`valor ${libre !== null && libre < 0 ? 'negativo' : ''}`}>
          {libre === null ? '—' : plata(libre)}
        </span>
        {sinSaldo && <span className="etiqueta">Se calcula cuando cargues tu saldo.</span>}
        {info === 'libre' && (
          <div className="info-texto">
            {saldo === null ? (
              <p>Disponible − lo vencido − lo que vence en {soloMes(mes).toLowerCase()}.</p>
            ) : (
              <p>
                Disponible <span className="sin-corte">{plata(saldo)}</span>
                {porMes.aPagar.vencido > 0 && (
                  <>
                    {' '}
                    − Vencido <span className="sin-corte">{plata(porMes.aPagar.vencido)}</span>
                  </>
                )}{' '}
                − A pagar en {soloMes(mes).toLowerCase()}{' '}
                <span className="sin-corte">{plata(porMes.aPagar.actual)}</span> ={' '}
                <span className="sin-corte">{plata(libre)}</span>.
              </p>
            )}
            {porMes.aPagar.siguiente > 0 && (
              <p>
                Lo que vence en {soloMes(sumarMeses(mes, 1)).toLowerCase()} (
                <span className="sin-corte">{plata(porMes.aPagar.siguiente)}</span>
                {tarjetasSiguiente > 0 &&
                  (tarjetasSiguiente === porMes.aPagar.siguiente ? (
                    ', todo de tarjetas'
                  ) : (
                    <>
                      , de los que <span className="sin-corte">{plata(tarjetasSiguiente)}</span> son de tarjetas
                    </>
                  ))}
                ) todavía no se resta: lo ves en A pagar.
              </p>
            )}
            {tarjetasMasAdelante > 0 && (
              <p>
                Además, en tarjetas tenés <span className="sin-corte">{plata(tarjetasMasAdelante)}</span> que vencen
                después.
              </p>
            )}
            <p>No incluye lo que tenés a cobrar: cuenta recién cuando lo cobrás.</p>
          </div>
        )}
      </div>

      {/* "Gastado" va con su detalle: es el total de esta lista, no parte de la cuenta del saldo. */}
      <div className="seccion-titulo">
        <h2 className="subtitulo">En qué gastaste en {nombreMes(mes).split(' ')[0].toLowerCase()}</h2>
        {/* Tocar el total abre Movimientos con los gastos del mes */}
        {movimientos !== null && gastado > 0 && (
          <Link to="/movimientos?tipo=gasto" className="seccion-total enlace-total">
            {plata(gastado)} ›
          </Link>
        )}
      </div>
      {movimientos === null ? (
        <p className="texto-suave">Cargando…</p>
      ) : porCategoria.length === 0 ? (
        <p className="texto-suave">
          Todavía no hay gastos en {moneda === 'USD' ? 'dólares' : 'pesos'} este mes. Cuando cargues, acá vas a ver
          cuánto se fue en cada categoría.
        </p>
      ) : (
        <ul className="lista categorias-mes">
          {porCategoria.map((c) =>
            c.porcentaje === null ? (
              // Descuentos de la tarjeta sin categoría (restan del total): sin barra ni porcentaje.
              <li key={c.id}>
                <Link to="/movimientos?tipo=gasto" className="categoria-mes">
                  <div className="categoria-mes-fila">
                    <span className="fila-mov-punto" style={{ background: 'var(--borde)' }} aria-hidden="true" />
                    <span className="categoria-mes-nombre">{c.nombre}</span>
                    <span className="categoria-mes-monto positivo">
                      {oculto ? plata(c.monto) : `−${plata(-c.monto)}`}
                    </span>
                  </div>
                </Link>
              </li>
            ) : (
              <li key={c.id}>
                {/* Cada categoría lleva a sus gastos del mes en Movimientos */}
                <Link to={`/movimientos?tipo=gasto&categoria=${c.id}`} className="categoria-mes">
                  <div className="categoria-mes-fila">
                    <span
                      className="fila-mov-punto"
                      style={{ background: c.color ?? 'var(--borde)' }}
                      aria-hidden="true"
                    />
                    <span className="categoria-mes-nombre">{c.nombre}</span>
                    <span className="categoria-mes-monto">{plata(c.monto)}</span>
                    <span className="categoria-mes-porcentaje">{c.porcentaje}%</span>
                  </div>
                  {/* La barra muestra qué parte del total del mes se fue en esta categoría */}
                  <div className="barra" aria-hidden="true">
                    <div
                      className="barra-relleno"
                      style={{
                        width: `${c.porcentaje}%`,
                        background: c.color ?? 'var(--acento)',
                      }}
                    />
                  </div>
                </Link>
              </li>
            ),
          )}
        </ul>
      )}
    </section>
  )
}
