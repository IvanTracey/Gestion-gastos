import { Link, useNavigate, useOutletContext } from 'react-router-dom'
import GuiaCarga from '../components/GuiaCarga.jsx'
import ParaQueSirve from '../components/ParaQueSirve.jsx'
import { useAvisos } from '../context/useAvisos.js'
import { useDatos } from '../context/useDatos.js'
import { CONSEJOS } from '../services/guia.js'
import { mostrarPrimerosPasos } from '../services/gastosService.js'

// Ajustes → Cómo usar la app: lo mismo que ve una cuenta nueva, para volver a leerlo.
export default function Ayuda() {
  const { uid } = useDatos()
  const { mostrarAviso } = useAvisos()
  const { abrirCarga } = useOutletContext()
  const navegar = useNavigate()

  function verPasos() {
    mostrarPrimerosPasos(uid, true).catch((e) =>
      mostrarAviso({ mensaje: `No se pudo guardar: ${e.message}`, error: true }),
    )
    navegar('/')
  }

  return (
    <section>
      <header className="pantalla-header">
        <div>
          <Link to="/ajustes" className="volver">
            ‹ Ajustes
          </Link>
          <h1>Cómo usar la app</h1>
        </div>
      </header>

      <h2 className="subtitulo">Cómo cargar cada gasto</h2>
      <GuiaCarga onElegir={(preset) => abrirCarga({ tipo: 'gasto', ...preset })} />

      <h2 className="subtitulo">Para sacarle provecho</h2>
      <ul className="lista-puntos">
        {CONSEJOS.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>

      <h2 className="subtitulo">Para qué sirve</h2>
      <ParaQueSirve />

      <button type="button" className="boton-secundario acento" onClick={verPasos}>
        Ver los primeros pasos en el Inicio
      </button>
    </section>
  )
}
