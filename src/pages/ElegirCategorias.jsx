import { useEffect, useState } from 'react'
import ElegirSugeridas from '../components/ElegirSugeridas.jsx'
import { useDatos } from '../context/useDatos.js'
import { elegirCategoriasIniciales } from '../services/gastosService.js'
import { elegibles } from '../services/opciones.js'
import { CATEGORIAS_SUGERIDAS } from '../services/sugeridos.js'

// Primer ingreso: "¿En qué gastás?". Aparece una sola vez, en cuentas nuevas,
// antes de entrar a la app (ver Layout). Las sugeridas vienen todas marcadas:
// el usuario desmarca las que no van.
export default function ElegirCategorias() {
  const { uid } = useDatos()
  // Si quedó un campo con foco (el teclado del registro), lo soltamos.
  useEffect(() => {
    document.activeElement?.blur()
  }, [])
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')

  async function confirmar(marcadas) {
    setOcupado(true)
    setError('')
    try {
      // Esperamos la confirmación: si falla, el usuario tiene que poder reintentar.
      await elegirCategoriasIniciales(uid, marcadas)
    } catch (e) {
      console.error(e)
      setError('No se pudo guardar. Revisá tu conexión y probá de nuevo.')
      setOcupado(false)
    }
  }

  return (
    <section className="pantalla-bienvenida">
      <header>
        <p className="etiqueta-suave">Paso 1 de 3</p>
        <h1>¿En qué gastás?</h1>
        <p className="texto-suave">
          Estas son las categorías sugeridas: desmarcá las que no vas a usar. Podés modificarlas o agregar nuevas cuando
          quieras en Ajustes → Categorías.
        </p>
      </header>
      <ElegirSugeridas
        iniciales={elegibles(CATEGORIAS_SUGERIDAS).map((s) => s.id)}
        onConfirmar={confirmar}
        textoBoton="Continuar"
        ocupado={ocupado}
        error={error}
      />
    </section>
  )
}
