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

// Día de cierre o vencimiento de una tarjeta: vacío → null (se completa
// después); si no, un número entero del 1 al 31.
export function normalizarDia(valor, nombre = 'El día') {
  if (valor === '' || valor === null || valor === undefined) return null
  const dia = Number(valor)
  if (!Number.isInteger(dia) || dia < 1 || dia > 31) throw new Error(`${nombre} tiene que ser un número del 1 al 31`)
  return dia
}

// ¿A esta tarjeta le faltan las fechas? (sin ellas no se pueden armar los períodos)
export function faltanFechas(medio) {
  return medio.tipo === 'credito' && (medio.diaCierre == null || medio.diaVencimiento == null)
}
