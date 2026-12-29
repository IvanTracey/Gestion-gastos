import { Link } from 'react-router-dom'
import { useAvisos } from '../context/useAvisos.js'
import { useDatos } from '../context/useDatos.js'
import { primerosPasos } from '../services/guia.js'
import { mostrarPrimerosPasos } from '../services/gastosService.js'
import { faltanFechasTarjeta } from '../services/tarjetas.js'

// "Primeros pasos", arriba del Inicio en las cuentas nuevas. Cada paso se tilda
// solo (ver guia.js) y tocarlo lleva directo a hacerlo. Se puede ocultar, y
// volver a ver desde Ajustes → Cómo usar la app.
export default function PrimerosPasos({ onCargar }) {
  const { uid, perfil, fijos, mediosPago, periodos } = useDatos()
  const { mostrarAviso } = useAvisos()
  const tarjetas = mediosPago.filter((m) => m.tipo === 'credito' && !m.archivado)
  const pasos = primerosPasos({
    perfil,
    fijos,
    tarjetas: tarjetas.length,
    tarjetasSinFechas: tarjetas.filter((m) => faltanFechasTarjeta(m, periodos)).length,
  })
  const hechos = pasos.filter((p) => p.hecho).length
  const terminado = hechos === pasos.length

  function ocultar() {
    const falla = (e) => mostrarAviso({ mensaje: `No se pudo guardar: ${e.message}`, error: true })
    mostrarPrimerosPasos(uid, false).catch(falla)
    mostrarAviso({ mensaje: 'La guía queda en Ajustes → Cómo usar la app' })
  }

  // El de los gastos se puede tocar aunque esté hecho: muestra los cuatro casos otra vez.
  const seToca = (p) => !p.hecho || p.id === 'gasto'

  const contenido = (p) => (
    <>
      <span className={`marca ${p.hecho ? 'activa' : ''}`} aria-hidden="true">
        {p.hecho ? '✓' : ''}
      </span>
      <span className="paso-textos">
        <span>{p.titulo}</span>
        {!p.hecho && <span className="texto-suave chico">{p.detalle}</span>}
        {p.hecho && <span className="solo-lectores">Hecho</span>}
        {p.hecho && p.id === 'gasto' && <span className="texto-suave chico">Ver los casos de nuevo</span>}
      </span>
      {seToca(p) && <span aria-hidden="true">›</span>}
    </>
  )

  return (
    <div className="tarjeta-dato primeros-pasos">
      <div className="tarjeta-encabezado">
        <h2>{terminado ? '¡Listo! Ya tenés lo principal' : 'Primeros pasos'}</h2>
        <span className="etiqueta">
          {hechos} de {pasos.length}
        </span>
      </div>
      <ul className="lista">
        {pasos.map((p) => (
          <li key={p.id}>
            {!seToca(p) ? (
              <span className="paso hecho">{contenido(p)}</span>
            ) : p.accion.ruta ? (
              <Link to={p.accion.ruta} className="paso">
                {contenido(p)}
              </Link>
            ) : (
              <button
                type="button"
                className={`paso ${p.hecho ? 'hecho' : ''}`}
                onClick={() => onCargar(p.accion.carga)}
              >
                {contenido(p)}
              </button>
            )}
          </li>
        ))}
      </ul>
      <button type="button" className={terminado ? 'boton-primario' : 'boton-texto'} onClick={ocultar}>
        {terminado ? 'Entendido' : 'Ocultar'}
      </button>
    </div>
  )
}
