import { useEffect, useState } from 'react'
import { Link, useNavigate, useOutletContext } from 'react-router-dom'
import FechasResumen, { AYUDA_FECHAS } from '../components/FechasResumen.jsx'
import { useAvisos } from '../context/useAvisos.js'
import { useDatos } from '../context/useDatos.js'
import { useHoy } from '../hooks/useHoy.js'
import { fechaCorta, fechaDesdeInput, formatearMoneda } from '../services/formato.js'
import { escucharMovimientos, guardarPeriodo, marcarPasoListo } from '../services/gastosService.js'
import { totalPesosDolares } from '../services/presentacion.js'
import {
  claveResumen,
  estadoTarjeta,
  mismoDiaMeses,
  rangoDeResumenes,
  validarFechasResumen,
} from '../services/tarjetas.js'

// "Poné la app al día" → Tus tarjetas. Por cada una: las fechas del resumen (van
// primero: sin ellas no se sabe en qué resumen cae cada compra), las compras en
// cuotas que falta terminar de pagar y las compras del resumen actual.
export default function EmpezarTarjetas() {
  const { uid, mediosPago, periodos, categorias } = useDatos()
  const { mostrarAviso } = useAvisos()
  const { abrirCarga } = useOutletContext()
  const navegar = useNavigate()
  const hoy = useHoy()
  const [movimientos, setMovimientos] = useState([])
  const tarjetas = mediosPago.filter((m) => m.tipo === 'credito' && !m.archivado)

  useEffect(() => {
    if (!uid) return
    const { desde } = rangoDeResumenes(hoy)
    return escucharMovimientos(uid, { desde, hasta: mismoDiaMeses(hoy, 60) }, setMovimientos, (e) => console.error(e))
  }, [uid, hoy])

  function listo() {
    marcarPasoListo(uid, 'tarjetas').catch((e) =>
      mostrarAviso({ mensaje: `No se pudo guardar: ${e.message}`, error: true }),
    )
    navegar('/empezar/fijos')
  }

  return (
    <section>
      <header className="pantalla-header">
        <div>
          <Link to="/" className="volver">
            ‹ Inicio
          </Link>
          <h1>{tarjetas.length === 1 ? 'Tu tarjeta' : 'Tus tarjetas'}</h1>
        </div>
      </header>
      <p className="texto-suave">
        Cargá solo lo que todavía debés. Te va a ayudar tener abierta la app{' '}
        {tarjetas.length === 1 ? 'de la tarjeta' : 'de cada tarjeta'}.
      </p>

      {tarjetas.map((medio) => (
        <Tarjeta
          key={medio.id}
          medio={medio}
          estado={estadoTarjeta(medio, periodos, movimientos, hoy)}
          movimientos={movimientos.filter((m) => m.medioPagoId === medio.id && m.tipo === 'gasto')}
          categorias={categorias}
          uid={uid}
          onError={(mensaje) => mostrarAviso({ mensaje, error: true })}
          onCargar={(extra) => abrirCarga({ tipo: 'gasto', credito: true, medioPagoId: medio.id, ...extra })}
        />
      ))}

      <div className="pie-paso grilla-2">
        <button type="button" className="boton-secundario" onClick={() => navegar('/')}>
          Seguir después
        </button>
        <button type="button" className="boton-primario" onClick={listo}>
          Listo, seguir
        </button>
      </div>
    </section>
  )
}

function Tarjeta({ medio, estado, movimientos, categorias, uid, onCargar, onError }) {
  const nombre = (m) => m.concepto || categorias.find((c) => c.id === m.categoriaId)?.nombre || 'Compra'
  // Una compra en cuotas son varios movimientos: se muestra una vez, con lo que falta.
  const enCuotas = Object.values(
    movimientos
      .filter((m) => m.compra)
      .reduce((grupos, m) => {
        const g = grupos[m.compra.id]
        if (!g || m.compra.cuota < g.compra.cuota) grupos[m.compra.id] = m
        return grupos
      }, {}),
  )
  const { cerrado, actual } = estado
  // Las del resumen que ya cerró y todavía no vence también se deben.
  const enUnPago = [...(cerrado?.compras ?? []), ...(actual?.compras ?? [])].filter((m) => !m.compra)

  return (
    <div className="tarjeta-dato tarjeta-arranque">
      <h2>{medio.nombre}</h2>
      {estado.sinFechas ? (
        <FechasDeArranque medio={medio} uid={uid} onError={onError} />
      ) : (
        <>
          <p className="etiqueta-pagado">
            ✓ Cierra el {fechaCorta(actual.periodo.cierre)} y vence el {fechaCorta(actual.periodo.vto)} ·{' '}
            <Link to="/agenda?ver=tarjetas" className="volver">
              Corregir
            </Link>
          </p>

          <div className="grupo-arranque">
            <p className="subtitulo chico">Cuotas que te faltan</p>
            <p className="texto-suave chico">
              Poné la compra como fue: el total, el día y en cuántas cuotas. Las que ya pagaste no se cargan.
            </p>
            <Lista
              filas={enCuotas.map((m) => ({
                id: m.compra.id,
                titulo: nombre(m),
                detalle: `faltan ${m.compra.cuotas - m.compra.cuota + 1} de ${m.compra.cuotas}`,
                monto: formatearMoneda(m.monto, m.moneda),
              }))}
            />
            <button type="button" className="boton-secundario acento" onClick={() => onCargar({ enCuotas: true })}>
              {enCuotas.length > 0 ? '+ Otra compra en cuotas' : '+ Compra en cuotas'}
            </button>
          </div>

          <div className="grupo-arranque">
            <p className="subtitulo chico">Compras en un pago de este resumen</p>
            <Lista
              filas={enUnPago.map((m) => ({
                id: m.id,
                titulo: nombre(m),
                detalle: fechaCorta(m.fecha),
                monto: formatearMoneda(m.monto, m.moneda),
              }))}
            />
            <button type="button" className="boton-secundario acento" onClick={() => onCargar({})}>
              {enUnPago.length > 0 ? '+ Otra compra' : '+ Compra'}
            </button>
          </div>

          <p className="aviso-info">
            {cerrado
              ? `El resumen que vence el ${fechaCorta(cerrado.periodo.vto)} ya cerró${cerrado.ARS || cerrado.USD ? ` y suma ${totalPesosDolares(cerrado)}` : ''}. Si todavía no lo pagaste, cargá sus compras con la fecha que tienen.`
              : `Este resumen suma ${totalPesosDolares(actual)}.`}{' '}
            Si no llegás a cargar todas las compras, no pasa nada: cuando confirmes el resumen con el total real, te
            ofrecemos cargar la diferencia.
          </p>
        </>
      )}
    </div>
  )
}

function Lista({ filas }) {
  if (filas.length === 0) return null
  return (
    <ul className="lista">
      {filas.map((f) => (
        <li key={f.id} className="fila-cuota">
          <span className="fila-cuota-nombre">
            {f.titulo}
            <span className="etiqueta-suave"> · {f.detalle}</span>
          </span>
          <span className="compra-periodo-monto">{f.monto}</span>
        </li>
      ))}
    </ul>
  )
}

function FechasDeArranque({ medio, uid, onError }) {
  const [fechas, setFechas] = useState({ cierre: '', vto: '' })
  const [error, setError] = useState('')

  function guardar(e) {
    e.preventDefault()
    const problema = validarFechasResumen(fechas.cierre, fechas.vto)
    if (problema) return setError(problema)
    const datos = { cierre: fechaDesdeInput(fechas.cierre), vto: fechaDesdeInput(fechas.vto) }
    guardarPeriodo(uid, medio.id, claveResumen(medio.id, datos.vto), datos).catch((err) =>
      onError(`No se pudo guardar: ${err.message}`),
    )
  }

  return (
    <form className="form-carga" onSubmit={guardar} noValidate>
      <p className="texto-suave chico">Primero, ¿cuándo cierra y vence tu próximo resumen? {AYUDA_FECHAS}</p>
      <FechasResumen cierre={fechas.cierre} vto={fechas.vto} onCambiar={setFechas} />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="boton-secundario acento">
        Guardar fechas
      </button>
    </form>
  )
}
