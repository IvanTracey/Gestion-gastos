// Reglas para las opciones del formulario (categorías, subcategorías y medios
// de pago): cómo se ordenan, cuáles se muestran y cómo detectar duplicados.
// Funciones puras, probadas en opciones.test.js.

// "  Supermercádo " → "supermercado". Sirve para comparar nombres sin que
// importen las mayúsculas, las tildes ni los espacios de más.
export function normalizar(nombre) {
  return nombre
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // saca las tildes
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
}

// Busca una opción con el mismo nombre (incluidas las archivadas).
// `mismoGrupo` filtra antes de comparar: por ejemplo, solo categorías del mismo tipo.
export function buscarPorNombre(lista, nombre, mismoGrupo = () => true) {
  const buscado = normalizar(nombre)
  return lista.find((op) => mismoGrupo(op) && normalizar(op.nombre) === buscado) ?? null
}

// Categorías activas de un tipo, las más usadas primero.
// A igual uso, respeta el orden original. La protegida ("Otros") siempre al final.
export function ordenarCategorias(categorias, tipo) {
  return categorias
    .filter((c) => c.tipo === tipo && !c.archivada)
    .sort((a, b) => {
      if (Boolean(a.protegida) !== Boolean(b.protegida)) return a.protegida ? 1 : -1
      return (b.usos ?? 0) - (a.usos ?? 0) || (a.orden ?? 0) - (b.orden ?? 0)
    })
}

// Las primeras `limite` opciones, asegurando que la elegida esté a la vista
// aunque esté más abajo en la lista.
export function opcionesVisibles(ordenadas, elegidaId, limite) {
  const primeras = ordenadas.slice(0, limite)
  if (!elegidaId || primeras.some((o) => o.id === elegidaId)) return primeras
  const elegida = ordenadas.find((o) => o.id === elegidaId)
  return elegida ? [...primeras.slice(0, limite - 1), elegida] : primeras
}

// Medios de pago activos. En los ingresos no aparecen las tarjetas de crédito
// (la plata no entra a una tarjeta).
export function mediosDisponibles(medios, tipoMovimiento) {
  const orden = { efectivo: 0, cuenta: 1, credito: 2 }
  return medios
    .filter((m) => !m.archivado && (tipoMovimiento !== 'ingreso' || m.tipo !== 'credito'))
    .sort((a, b) => orden[a.tipo] - orden[b.tipo] || a.nombre.localeCompare(b.nombre, 'es'))
}

// Paleta para las categorías nuevas: se elige el color menos usado.
export const COLORES = ['#5dcaa5', '#7aa7f0', '#efb04a', '#f08a7e', '#b392f0', '#e58fc4', '#6fcfd8', '#c9d36a']

export function colorSiguiente(categorias) {
  const usos = Object.fromEntries(COLORES.map((c) => [c, 0]))
  for (const c of categorias) if (c.color in usos) usos[c.color]++
  return COLORES.reduce((mejor, c) => (usos[c] < usos[mejor] ? c : mejor), COLORES[0])
}

export const NOMBRE_MAX = 40

export const NOMBRES_TIPO_MEDIO = {
  efectivo: 'Efectivo',
  cuenta: 'Dinero en cuenta',
  credito: 'Crédito',
}

// ---------------------------------------------------------------------------
// Categorías sugeridas: elegir cuáles tener ("¿En qué gastás?" y "Revisar sugeridas")
// ---------------------------------------------------------------------------

// La categoría del usuario que corresponde a una sugerida: la que tiene el
// mismo id (se creó desde la sugerida) o, si no, una del mismo tipo con el
// mismo nombre (la creó a mano).
function correspondiente(sugerida, actuales) {
  return (
    actuales.find((c) => c.id === sugerida.id) ??
    buscarPorNombre(actuales, sugerida.datos.nombre, (c) => c.tipo === sugerida.datos.tipo)
  )
}

// Sugeridas que se pueden elegir (las protegidas, como "Otros", están siempre).
export const elegibles = (sugeridas) => sugeridas.filter((s) => !s.datos.protegida)

// Qué sugeridas aparecen marcadas al abrir la selección: las que el usuario ya tiene activas.
// Sin categorías (cuenta nueva), van todas marcadas.
export function marcadasIniciales(sugeridas, actuales) {
  const lista = elegibles(sugeridas)
  if (actuales.every((c) => c.protegida)) return new Set(lista.map((s) => s.id))
  return new Set(lista.filter((s) => correspondiente(s, actuales)?.archivada === false).map((s) => s.id))
}

// Qué hay que hacer para que las categorías del usuario coincidan con lo marcado.
// Solo toca las sugeridas: las categorías creadas a mano no se mueven.
// → { crear: [sugeridas], reactivar: [categorías], quitar: [categorías] }
export function planSugeridas(sugeridas, actuales, marcadas) {
  const plan = { crear: [], reactivar: [], quitar: [] }
  for (const s of elegibles(sugeridas)) {
    const existente = correspondiente(s, actuales)
    if (marcadas.has(s.id)) {
      if (!existente) plan.crear.push(s)
      else if (existente.archivada) plan.reactivar.push(existente)
    } else if (existente && !existente.archivada && !existente.protegida) {
      plan.quitar.push(existente)
    }
  }
  return plan
}

// Bienvenida: lo que se guarda según lo elegido en "¿En qué gastás?" y en las
// subcategorías. Devuelve la lista de { id, datos } (sin las protegidas, que ya existen).
// - `propias`: categorías que agregó, con la misma forma que las sugeridas.
// - `quitadas`: Set de ids de subcategorías desmarcadas.
// - `agregadas`: { [categoriaId]: [{ id, nombre }] }.
export function categoriasDeBienvenida(sugeridas, { marcadas, propias = [], quitadas = new Set(), agregadas = {} }) {
  return [...elegibles(sugeridas), ...propias]
    .filter((c) => marcadas.has(c.id))
    .map(({ id, datos }) => ({
      id,
      datos: {
        ...datos,
        subcategorias: [
          ...datos.subcategorias,
          ...(agregadas[id] ?? []).map((s) => ({ id: s.id, nombre: s.nombre, archivada: false })),
        ].filter((s) => !quitadas.has(s.id)),
      },
    }))
}

// Qué pasa al quitar algo, según cuántos movimientos lo usan.
// `que`: { nombre: 'la categoría', femenino: true } o { nombre: 'el medio de pago', femenino: false }
export function textoAlQuitar(usos, que = { nombre: 'la categoría', femenino: true }) {
  const lo = que.femenino ? 'la' : 'lo'
  if (usos === 0) return `Nunca ${lo} usaste: ${que.nombre} se borra.`
  // Categorías y subcategorías cuentan también los fijos (ver contarUsos).
  const cosa = que.conFijos ? ' o fijo' : ''
  const movs = usos === 1 ? `1 movimiento${cosa}` : `${usos} movimientos${cosa ? ' o fijos' : ''}`
  const seccion = que.femenino ? 'Archivadas' : 'Archivados'
  return `Tiene ${movs}: ${lo} ocultamos de la carga, pero tus movimientos ${lo} conservan. Podés reactivar${lo} desde "${seccion}".`
}

// ---------------------------------------------------------------------------
// Primer ingreso: "¿Con qué pagás?"
// ---------------------------------------------------------------------------

// Revisa la lista de medios elegidos antes de guardarla.
// `items`: [{ id, nombre, tipo, marcado }]. Devuelve { crear, quitarEfectivo }
// o lanza un error con un texto para mostrar.
// - crear: los marcados, con el nombre limpio ({ id, nombre, tipo }).
// - quitarEfectivo: true si se desmarcó Efectivo (ya existe: hay que borrarlo).
export function planMediosIniciales(items) {
  const marcados = items.filter((i) => i.marcado)
  const vistos = new Set()
  const crear = marcados.map((i) => {
    const nombre = i.nombre.trim().replace(/\s+/g, ' ')
    if (!nombre) throw new Error('Hay un medio de pago sin nombre')
    if (nombre.length > NOMBRE_MAX) throw new Error(`“${nombre}” es muy largo: hasta ${NOMBRE_MAX} letras`)
    const clave = normalizar(nombre)
    if (vistos.has(clave)) throw new Error(`“${nombre}” está dos veces`)
    vistos.add(clave)
    return { id: i.id, nombre, tipo: i.tipo }
  })
  const efectivo = items.find((i) => i.id === 'efectivo')
  return { crear, quitarEfectivo: Boolean(efectivo && !efectivo.marcado) }
}
