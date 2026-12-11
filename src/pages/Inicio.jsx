// Pantalla de inicio: cuánta plata tenés, cuánto gastaste este mes, qué falta
// pagar y en qué se fue.
//
// De dónde sale cada número:
// - Disponible: el servidor suma el impactoSaldo de TODOS tus movimientos
//   (obtenerSaldos). Se vuelve a pedir cada vez que el servidor confirma un cambio.
// - Gastado y "En qué gastaste": los movimientos de este mes, en vivo.
// - Pendiente: todos los pendientes, de cualquier mes, en vivo.
// - Por cobrar: ingresos agendados (no suman a "libre": todavía no entraron).
// - Te queda libre: disponible − pendiente.
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Segmentado } from '../components/Opciones.jsx'
import { useDatos } from '../context/useDatos.js'
import {
  calcularLibre,
  totalComprasCredito,
  totalesPorMoneda,
  totalPendiente,
  totalPorCobrar,
} from '../services/calculos.js'
import { formatearMoneda, inicioDeMes, nombreMes, sumarMeses } from '../services/formato.js'
import { escucharMovimientos, escucharPendientes, obtenerSaldos } from '../services/gastosService.js'
import { faltanFechas } from '../services/opciones.js'
import { resumenPorCategoria } from '../services/presentacion.js'

const VACIO = []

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
  const pendiente = useMemo(() => totalPendiente(pendientes, moneda), [pendientes, moneda])
  const porCobrar = useMemo(() => totalPorCobrar(pendientes, moneda), [pendientes, moneda])
  const porCategoria = useMemo(
    () => resumenPorCategoria(delMes, moneda, categoriasPorId),
    [delMes, moneda, categoriasPorId],
  )
  const saldo = saldos?.[moneda] ?? null
  const tarjetasSinFechas = mediosPago.filter((m) => !m.archivado && faltanFechas(m))

  const plata = (monto) => (monto === null ? '—' : formatearMoneda(monto, moneda))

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
        <span className="etiqueta">Disponible</span>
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
      </div>

      <div className="grilla-2">
        <div className="tarjeta-dato">
          <span className="etiqueta">Gastado este mes</span>
          <span className="valor">{movimientos === null ? '—' : plata(gastado)}</span>
        </div>
        <Link to="/a-pagar" className="tarjeta-dato tarjeta-enlace">
          <span className="etiqueta">Pendiente</span>
          <span className="valor alerta">{plata(pendiente)}</span>
        </Link>
      </div>

      {/* Versión inicial: aparece solo si hay cobros agendados. El diseño
          definitivo de "Por cobrar" en el inicio queda para revisar juntos. */}
      {porCobrar > 0 && (
        <Link to="/a-pagar" className="tarjeta-dato tarjeta-enlace fila-dato">
          <span className="etiqueta">Por cobrar</span>
          <span className="valor positivo">{plata(porCobrar)}</span>
        </Link>
      )}

      <div className="tarjeta-dato libre">
        <span className="etiqueta">Te queda libre</span>
        <span className={`valor ${saldo !== null && calcularLibre(saldo, pendiente) < 0 ? 'negativo' : ''}`}>
          {saldo === null ? '—' : plata(calcularLibre(saldo, pendiente))}
        </span>
        {conTarjeta > 0 && (
          <span className="etiqueta">
            Este mes también gastaste {plata(conTarjeta)} con tarjeta: se descuenta cuando pagues el resumen.
          </span>
        )}
      </div>

      <h2 className="subtitulo">En qué gastaste en {nombreMes(mes).split(' ')[0].toLowerCase()}</h2>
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
            <li key={c.id} className="categoria-mes">
              <div className="categoria-mes-fila">
                <span className="fila-mov-punto" style={{ background: c.color ?? 'var(--borde)' }} aria-hidden="true" />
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
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
