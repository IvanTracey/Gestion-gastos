// Lo que comparten todos los archivos de la capa de datos: las rutas de
// Firestore, ids nuevos, la conversión de documentos y las constantes.

import { collection, doc, Timestamp } from 'firebase/firestore'
import { db } from '../../firebase/config.js'
import { NOMBRE_MAX } from '../opciones.js'

export const TIPOS_MOVIMIENTO = ['gasto', 'ingreso', 'pagoResumen', 'ajuste', 'descuento']
export const MONEDAS = ['ARS', 'USD']
export const ESTADOS = ['pagado', 'pendiente']
export const TIPOS_MEDIO_PAGO = ['efectivo', 'cuenta', 'credito']

// Atajos para no repetir la ruta de cada colección.
export const col = (uid, nombre) => collection(db, 'users', uid, nombre)
export const docRef = (uid, nombre, id) => doc(db, 'users', uid, nombre, id)
export const docUsuario = (uid) => doc(db, 'users', uid)

// Un id nuevo, generado en el celular (no hace falta preguntarle al servidor).
export const nuevoId = (uid, coleccion) => doc(col(uid, coleccion)).id

// Convierte un documento de Firestore en un objeto simple: { id, ...datos },
// con las fechas como Date de JavaScript.
export function aObjeto(snap) {
  const datos = snap.data()
  for (const clave of ['fecha', 'fechaVto', 'fechaCierre', 'creadoEn']) {
    if (datos[clave] instanceof Timestamp) datos[clave] = datos[clave].toDate()
  }
  // Cuotas (PR #20): la fecha de la compra va dentro de `compra`.
  if (datos.compra?.fecha instanceof Timestamp) datos.compra = { ...datos.compra, fecha: datos.compra.fecha.toDate() }
  // Fijos: el vencimiento que cubre un movimiento, y las fechas de la ficha.
  if (datos.fijo?.fecha instanceof Timestamp) datos.fijo = { ...datos.fijo, fecha: datos.fijo.fecha.toDate() }
  for (const clave of ['desde', 'hasta', 'pausadoDesde']) {
    if (datos[clave] instanceof Timestamp) datos[clave] = datos[clave].toDate()
  }
  if (Array.isArray(datos.montos))
    datos.montos = datos.montos.map((m) => (m.desde instanceof Timestamp ? { ...m, desde: m.desde.toDate() } : m))
  return { id: snap.id, ...datos }
}

export function validarNombre(nombre) {
  const limpio = nombre.trim().replace(/\s+/g, ' ')
  if (!limpio) throw new Error('Escribí un nombre')
  if (limpio.length > NOMBRE_MAX) throw new Error(`El nombre puede tener hasta ${NOMBRE_MAX} letras`)
  return limpio
}
