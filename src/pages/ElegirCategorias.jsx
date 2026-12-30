import { useEffect, useState } from 'react'
import CrearOpcion from '../components/CrearOpcion.jsx'
import ElegirSugeridas from '../components/ElegirSugeridas.jsx'
import { Bloque, Chip } from '../components/Opciones.jsx'
import { useDatos } from '../context/useDatos.js'
import { elegirCategoriasIniciales } from '../services/gastosService.js'
import { buscarPorNombre, categoriasDeBienvenida, colorSiguiente, elegibles } from '../services/opciones.js'
import { CATEGORIAS_SUGERIDAS, EJEMPLOS_SUBCATEGORIA } from '../services/sugeridos.js'

// Primer ingreso, pasos 1 y 2: las categorías y sus subcategorías. Aparece una
// sola vez, en cuentas nuevas, antes de entrar a la app (ver Layout). Vale la pena
// elegir bien: con las subcategorías se arma después "Lo que se repite".
// Las sugeridas vienen marcadas: el usuario desmarca las que no van y agrega las
// suyas. Se guarda todo junto, al final del paso 2.
export default function ElegirCategorias() {
  const { uid } = useDatos()
  const [marcadas, setMarcadas] = useState(() => new Set(elegibles(CATEGORIAS_SUGERIDAS).map((s) => s.id)))
  const [propias, setPropias] = useState([]) // [{ id, datos }], como las sugeridas
  const [enDetalle, setEnDetalle] = useState(false) // paso 2
  const [quitadas, setQuitadas] = useState(() => new Set()) // ids de subcategorías
  const [agregadas, setAgregadas] = useState({}) // { [categoriaId]: [{ id, nombre }] }
  const [creandoEn, setCreandoEn] = useState(null) // id de la categoría
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')

  // Al cambiar de paso: arriba de todo, y sin el teclado abierto (el del registro).
  useEffect(() => {
    document.activeElement?.blur()
    window.scrollTo(0, 0)
  }, [enDetalle])

  function agregarCategoria(texto, tipo, lista) {
    const nombre = texto.trim()
    if (!nombre) throw new Error('Escribí un nombre.')
    const datos = lista.map((c) => c.datos)
    const repetida = buscarPorNombre(datos, nombre, (c) => c.tipo === tipo)
    if (repetida) throw new Error(`Ya está "${repetida.nombre}"`)
    const id = `${tipo === 'gasto' ? 'g' : 'i'}-propia-${Date.now().toString(36)}`
    const nueva = {
      nombre,
      tipo,
      color: colorSiguiente(datos),
      icono: null,
      orden: lista.length,
      archivada: false,
      protegida: false,
      usos: 0,
      subcategorias: [],
    }
    setPropias((antes) => [...antes, { id, datos: nueva }])
    return id
  }

  function agregarSub(categoria, texto) {
    const nombre = texto.trim()
    if (!nombre) throw new Error('Escribí un nombre.')
    const todas = [...categoria.datos.subcategorias, ...(agregadas[categoria.id] ?? [])]
    const repetida = buscarPorNombre(todas, nombre)
    if (repetida) throw new Error(`Ya está "${repetida.nombre}"`)
    const nueva = { id: `s-propia-${Date.now().toString(36)}`, nombre }
    setAgregadas((antes) => ({ ...antes, [categoria.id]: [...(antes[categoria.id] ?? []), nueva] }))
    setCreandoEn(null)
  }

  const alternarSub = (id) =>
    setQuitadas((antes) => {
      const nuevas = new Set(antes)
      if (!nuevas.delete(id)) nuevas.add(id)
      return nuevas
    })

  async function confirmar() {
    setOcupado(true)
    setError('')
    try {
      // Esperamos la confirmación: si falla, el usuario tiene que poder reintentar.
      await elegirCategoriasIniciales(
        uid,
        categoriasDeBienvenida(CATEGORIAS_SUGERIDAS, { marcadas, propias, quitadas, agregadas }),
      )
    } catch (e) {
      console.error(e)
      setError('No se pudo guardar. Revisá tu conexión y probá de nuevo.')
      setOcupado(false)
    }
  }

  if (!enDetalle) {
    return (
      <section className="pantalla-bienvenida">
        <header>
          <p className="etiqueta-suave">Paso 1 de 3</p>
          <h1>¿En qué gastás?</h1>
          <p className="texto-suave">
            Tomate unos minutos para dejarlas a tu medida: con esto te armamos después la carga, y vas a escribir mucho
            menos. Desmarcá las que no uses y agregá las que falten.
          </p>
        </header>
        <ElegirSugeridas
          iniciales={marcadas}
          propias={propias}
          onAgregar={agregarCategoria}
          onConfirmar={(elegidas) => {
            setMarcadas(elegidas)
            setEnDetalle(true)
          }}
          textoBoton="Continuar"
        />
      </section>
    )
  }

  const elegidas = [...elegibles(CATEGORIAS_SUGERIDAS), ...propias].filter(
    (c) => marcadas.has(c.id) && c.datos.tipo === 'gasto',
  )
  return (
    <section className="pantalla-bienvenida">
      <header>
        <p className="etiqueta-suave">Paso 2 de 3</p>
        <h1>¿Qué hay en cada una?</h1>
        <p className="texto-suave">
          Dejá marcado solo lo que pagás. Estas mismas opciones te van a aparecer para cargar tus gastos fijos.
        </p>
      </header>
      <div className="form-carga">
        {elegidas.map((c) => (
          <Bloque key={c.id} titulo={c.datos.nombre}>
            <div className="chips">
              {[...c.datos.subcategorias, ...(agregadas[c.id] ?? [])].map((s) => (
                <Chip key={s.id} color={c.datos.color} activo={!quitadas.has(s.id)} onClick={() => alternarSub(s.id)}>
                  {s.nombre}
                </Chip>
              ))}
              {creandoEn !== c.id && (
                <Chip className="chip-nueva" onClick={() => setCreandoEn(c.id)}>
                  + Nueva
                </Chip>
              )}
            </div>
            {creandoEn === c.id && (
              <CrearOpcion
                placeholder={EJEMPLOS_SUBCATEGORIA[c.id] ?? 'Nombre de la subcategoría'}
                onCrear={(nombre) => agregarSub(c, nombre)}
                onCancelar={() => setCreandoEn(null)}
              />
            )}
          </Bloque>
        ))}
        <p className="campo-ayuda">Las podés cambiar cuando quieras en Ajustes → Categorías.</p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button type="button" className="boton-primario" disabled={ocupado} onClick={confirmar}>
          {ocupado ? 'Guardando…' : 'Continuar'}
        </button>
        <button type="button" className="boton-texto" disabled={ocupado} onClick={() => setEnDetalle(false)}>
          Volver a las categorías
        </button>
      </div>
    </section>
  )
}
