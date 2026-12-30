import { useEffect } from 'react'
import ParaQueSirve from '../components/ParaQueSirve.jsx'
import { useAuth } from '../context/useAuth.js'

// Lo primero que ve una cuenta nueva: para qué sirve la app y cómo sacarle
// provecho. Después vienen las dos preguntas (ver Layout).
export default function Bienvenida({ onEmpezar }) {
  const { usuario } = useAuth()
  // Si quedó un campo con foco (el teclado del registro), lo soltamos.
  useEffect(() => {
    document.activeElement?.blur()
  }, [])

  return (
    <section className="pantalla-bienvenida repartida">
      <header>
        <h1>¡Hola{usuario?.nombre ? `, ${usuario.nombre}` : ''}!</h1>
        <p className="texto-suave">Acá vas a tener tu plata ordenada en un solo lugar. Te sirve para:</p>
      </header>
      <ParaQueSirve />
      <p className="aviso-info">
        La clave es cargar todo: lo que gastás y también lo que todavía tenés que pagar. Cuanto más completo, más
        precisa es la app.
      </p>
      <div className="bienvenida-pie">
        <p className="campo-ayuda centrado">
          Son 3 pasos. Tomate tu tiempo: elegir bien ahora te ahorra trabajo después.
        </p>
        <button type="button" className="boton-primario" onClick={onEmpezar}>
          Empezar
        </button>
      </div>
    </section>
  )
}
