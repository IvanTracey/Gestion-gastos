// Categorías y subcategorías. También contarUsos, que usan las
// categorías y los medios de pago para decidir si borrar o archivar.
// Es parte de la capa de datos: ver gastosService.js.

import {
  arrayUnion,
  deleteDoc,
  getCountFromServer,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'
import { buscarPorNombre } from '../opciones.js'
import { col, docRef, nuevoId, aObjeto, validarNombre } from './base.js'

// ---------------------------------------------------------------------------
// Categorías (se archivan, nunca se borran: el historial las sigue usando)
// ---------------------------------------------------------------------------

export function escucharCategorias(uid, alCambiar, alFallar) {
  const q = query(col(uid, 'categorias'), orderBy('orden'))
  return onSnapshot(q, (snap) => alCambiar(snap.docs.map(aObjeto)), alFallar)
}

export function crearCategoria(uid, { nombre, tipo, color, icono = null, orden = 0 }) {
  const id = nuevoId(uid, 'categorias')
  const listo = setDoc(docRef(uid, 'categorias', id), {
    nombre: validarNombre(nombre),
    tipo, // 'gasto' | 'ingreso'
    color,
    icono,
    orden,
    archivada: false,
    protegida: false,
    usos: 0,
    subcategorias: [],
  })
  return { id, listo }
}

// Cuántos movimientos (y fijos) usan una categoría, subcategoría o medio de pago.
// Lo cuenta el servidor sin descargar nada (1 lectura cada 1000).
// `campo`: 'categoriaId' | 'subcategoriaId' | 'medioPagoId'. Necesita conexión.
// Los fijos cuentan: una categoría que solo usa un fijo (todavía sin pagar) no
// se tiene que borrar, porque el fijo quedaría sin categoría.
export async function contarUsos(uid, campo, id) {
  const [movimientos, fijos] = await Promise.all([
    getCountFromServer(query(col(uid, 'movimientos'), where(campo, '==', id))),
    campo === 'medioPagoId'
      ? null
      : getCountFromServer(query(col(uid, 'fijos'), where(campo, '==', id))).catch(() => null),
  ])
  return movimientos.data().count + (fijos?.data().count ?? 0)
}

// Renombrar y cambiar el color. No se permiten dos activas del mismo tipo con el mismo nombre.
export function editarCategoria(uid, categoria, { nombre, color }, todas = []) {
  const limpio = validarNombre(nombre)
  const otra = buscarPorNombre(todas, limpio, (c) => c.id !== categoria.id && c.tipo === categoria.tipo && !c.archivada)
  if (otra) throw new Error(`Ya tenés una categoría llamada "${otra.nombre}"`)
  return updateDoc(docRef(uid, 'categorias', categoria.id), { nombre: limpio, color })
}

// Quitar: si nunca se usó (usos === 0) se borra; si se usó, se archiva.
// "Otros" (protegida) no se puede quitar: es la red de seguridad.
export function quitarCategoria(uid, categoria, usos) {
  if (categoria.protegida) throw new Error(`"${categoria.nombre}" no se puede quitar, solo renombrar`)
  const ref = docRef(uid, 'categorias', categoria.id)
  return usos > 0 ? updateDoc(ref, { archivada: true }) : deleteDoc(ref)
}

export function reactivarCategoria(uid, id) {
  return updateDoc(docRef(uid, 'categorias', id), { archivada: false })
}

// Las subcategorías viven dentro del documento de su categoría, como lista.
// arrayUnion agrega un elemento sin pisar la lista (aunque otro dispositivo
// la haya cambiado recién).
export function crearSubcategoria(uid, categoriaId, nombre) {
  const id = nuevoId(uid, 'categorias')
  const listo = updateDoc(docRef(uid, 'categorias', categoriaId), {
    subcategorias: arrayUnion({ id, nombre: validarNombre(nombre), archivada: false }),
  })
  return { id, listo }
}

// Para cambiar un elemento de la lista hay que reescribirla entera.
function cambiarSubcategorias(uid, categoria, cambiar) {
  return updateDoc(docRef(uid, 'categorias', categoria.id), { subcategorias: cambiar(categoria.subcategorias ?? []) })
}

export function reactivarSubcategoria(uid, categoria, subcategoriaId) {
  return cambiarSubcategorias(uid, categoria, (lista) =>
    lista.map((s) => (s.id === subcategoriaId ? { ...s, archivada: false } : s)),
  )
}

export function renombrarSubcategoria(uid, categoria, subcategoriaId, nombre) {
  const limpio = validarNombre(nombre)
  const otra = buscarPorNombre(categoria.subcategorias ?? [], limpio, (s) => s.id !== subcategoriaId && !s.archivada)
  if (otra) throw new Error(`Ya tenés una subcategoría llamada "${otra.nombre}"`)
  return cambiarSubcategorias(uid, categoria, (lista) =>
    lista.map((s) => (s.id === subcategoriaId ? { ...s, nombre: limpio } : s)),
  )
}

// Igual que las categorías: si nunca se usó se saca de la lista; si se usó, se archiva.
export function quitarSubcategoria(uid, categoria, subcategoriaId, usos) {
  return cambiarSubcategorias(uid, categoria, (lista) =>
    usos > 0
      ? lista.map((s) => (s.id === subcategoriaId ? { ...s, archivada: true } : s))
      : lista.filter((s) => s.id !== subcategoriaId),
  )
}
