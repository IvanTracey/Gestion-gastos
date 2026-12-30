import { Link } from 'react-router-dom'
import { useAvisos } from '../context/useAvisos.js'
import { useDatos } from '../context/useDatos.js'
import { pasosParaArrancar } from '../services/guia.js'
import { mostrarPrimerosPasos } from '../services/gastosService.js'

// "Poné la app al día", arriba del Inicio en las cuentas nuevas (ver guia.js).
// Cada paso tiene su pantalla y se puede volver a entrar aunque esté hecho. Se
// puede ocultar, y volver a ver desde Ajustes → Cómo usar la app.
export default function PrimerosPasos({ onCargar }) {
  const { uid, perfil, mediosPago } = useDatos()
  const { mostrarAviso } = useAvisos()
  const pasos = pasosParaArrancar({
    perfil,
    tarjetas: mediosPago.filter((m) => m.tipo === 'credito' && !m.archivado).length,
  })
  const hechos = pasos.filter((p) => p.hecho).length
  const terminado = hechos === pasos.length

  function ocultar() {
    const falla = (e) => mostrarAviso({ mensaje: `No se pudo guardar: ${e.message}`, error: true })
    mostrarPrimerosPasos(uid, false).catch(falla)
    mostrarAviso({ mensaje: 'La guía queda en Ajustes → Cómo usar la app' })
  }

  return (
    <div className="tarjeta-dato primeros-pasos">
      <div className="tarjeta-encabezado">
        <h2>{terminado ? '¡Listo! Tu app está al día' : 'Poné la app al día'}</h2>
        <span className="etiqueta">
          {hechos} de {pasos.length}
        </span>
      </div>
      <p className="texto-suave chico">
        {terminado
          ? 'Desde ahora, cargá cada gasto con “+” cuando lo hacés.'
          : 'Con esto los números te sirven desde hoy. Podés cortar y seguir otro día.'}
      </p>
      <ul className="lista">
        {pasos.map((p) => (
          <li key={p.id}>
            <Link to={p.ruta} className={`paso ${p.hecho ? 'hecho' : ''}`}>
              <span className={`marca ${p.hecho ? 'activa' : ''}`} aria-hidden="true">
                {p.hecho ? '✓' : ''}
              </span>
              <span className="paso-textos">
                <span>{p.titulo}</span>
                {p.hecho ? (
                  <span className="solo-lectores">Hecho</span>
                ) : (
                  <span className="texto-suave chico">{p.detalle}</span>
                )}
              </span>
              <span aria-hidden="true">›</span>
            </Link>
          </li>
        ))}
      </ul>
      {terminado && (
        <button
          type="button"
          className="boton-secundario acento"
          onClick={() => onCargar({ tipo: 'gasto', guia: true })}
        >
          Ver cómo cargar cada gasto
        </button>
      )}
      <button type="button" className={terminado ? 'boton-primario' : 'boton-texto'} onClick={ocultar}>
        {terminado ? 'Entendido' : 'Ocultar'}
      </button>
    </div>
  )
}
