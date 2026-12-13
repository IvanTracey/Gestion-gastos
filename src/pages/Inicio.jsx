// Pantalla de inicio: cuánta plata tenés, cuánto gastaste este mes, qué falta
// pagar y en qué se fue.
//
// De dónde sale cada número:
// - Disponible: el servidor suma el impactoSaldo de TODOS tus movimientos
//   (obtenerSaldos). Se vuelve a pedir cada vez que el servidor confirma un cambio.
// - "En qué gastaste" y su total (gastado): los movimientos de este mes, en vivo.
// - A pagar: lo agendado para pagar, de cualquier mes, en vivo.
// - A cobrar: ingresos agendados (no suman a "libre": todavía no entraron).
// - Te queda libre: disponible − a pagar.
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { IconOjo, IconOjoTachado } from '../components/Icons.jsx'
import { BotonInfo, Segmentado } from '../components/Opciones.jsx'
import { useDatos } from '../context/useDatos.js'
import {
  calcularLibre,
  totalComprasCredito,
  totalesPorMoneda,
  totalACobrar,
  totalAPagar,
} from '../services/calculos.js'
import { formatearMoneda, inicioDeMes, nombreMes, sumarMeses } from '../services/formato.js'
import { escucharMovimientos, escucharPendientes, obtenerSaldos } from '../services/gastosService.js'
import { faltanFechas } from '../services/opciones.js'
import { resumenPorCategoria } from '../services/presentacion.js'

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

export default function Inicio() {
  const { uid, categorias, mediosPago, perfil } = useDatos()
  // El mes y la moneda inicial se calculan una sola vez, al abrir la pantalla.
  const [mes] = useState(() => inicioDeMes(new Date()))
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
  const pendiente = useMemo(() => totalAPagar(pendientes, moneda), [pendientes, moneda])
  const porCobrar = useMemo(() => totalACobrar(pendientes, moneda), [pendientes, moneda])
  const porCategoria = useMemo(
    () => resumenPorCategoria(delMes, moneda, categoriasPorId),
    [delMes, moneda, categoriasPorId],
  )
  const saldo = saldos?.[moneda] ?? null
  const tarjetasSinFechas = mediosPago.filter((m) => !m.archivado && faltanFechas(m))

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

      {tarjetasSinFechas.length > 0 && (
        <Link to="/ajustes/medios" className="aviso aviso-enlace">
          {tarjetasSinFechas.length === 1
            ? `A tu tarjeta ${tarjetasSinFechas[0].nombre} le faltan el día de cierre y el de vencimiento.`
            : `A ${tarjetasSinFechas.length} tarjetas les faltan el día de cierre y el de vencimiento.`}{' '}
          <strong>Completalos ›</strong>
        </Link>
      )}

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
        <span className={`valor grande ${saldo !== null && saldo < 0 ? 'negativo' : ''}`}>{plata(saldo)}</span>
        {problemaSaldo && (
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

      {/* Lo que sale y lo que entra, lado a lado. Los dos llevan a la Agenda. */}
      <div className="grilla-2">
        <Link to="/agenda" className="tarjeta-dato tarjeta-enlace">
          <span className="etiqueta">A pagar</span>
          <span className="valor alerta">{plata(pendiente)}</span>
        </Link>
        <Link to="/agenda" className="tarjeta-dato tarjeta-enlace">
          <span className="etiqueta">A cobrar</span>
          <span className="valor positivo">{plata(porCobrar)}</span>
        </Link>
      </div>

      <div className="tarjeta-dato libre">
        <div className="tarjeta-encabezado">
          <span className="etiqueta">Te queda libre</span>
          <BotonInfo abierto={info === 'libre'} onCambiar={alternarInfo('libre')} etiqueta="Cómo se calcula lo libre" />
        </div>
        <span className={`valor ${saldo !== null && calcularLibre(saldo, pendiente) < 0 ? 'negativo' : ''}`}>
          {saldo === null ? '—' : plata(calcularLibre(saldo, pendiente))}
        </span>
        {info === 'libre' && (
          <div className="info-texto">
            {saldo === null ? (
              <p>Disponible − A pagar.</p>
            ) : (
              <p>
                Disponible <span className="sin-corte">{plata(saldo)}</span> − A pagar{' '}
                <span className="sin-corte">{plata(pendiente)}</span> ={' '}
                <span className="sin-corte">{plata(calcularLibre(saldo, pendiente))}</span>.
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
          {porCategoria.map((c) => (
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
          ))}
        </ul>
      )}
    </section>
  )
}
