// Capa de datos: el ÚNICO archivo de la app que habla con Firestore.
// Las pantallas llaman a estas funciones y no saben dónde se guardan los datos.
// Si mañana pasamos a un backend propio (Node o Python), cambiamos este
// archivo y el resto de la app queda igual.
//
// Estructura en Firestore (todo dentro de la carpeta de cada usuario):
//   users/{uid}                 → nombre visible y últimos valores usados
//   users/{uid}/movimientos     → gastos, ingresos, pagos de resumen y ajustes
//   users/{uid}/categorias      → categorías de gastos e ingresos
//   users/{uid}/mediosPago      → efectivo, dinero en cuenta o crédito

import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore'
import { db } from '../firebase/config.js'

export const TIPOS_MOVIMIENTO = ['gasto', 'ingreso', 'pagoResumen', 'ajuste']
export const MONEDAS = ['ARS', 'USD']
export const ESTADOS = ['pagado', 'pendiente']
export const TIPOS_MEDIO_PAGO = ['efectivo', 'cuenta', 'credito']

// Atajos para no repetir la ruta de cada colección.
const col = (uid, nombre) => collection(db, 'users', uid, nombre)
const docRef = (uid, nombre, id) => doc(db, 'users', uid, nombre, id)

// Convierte un documento de Firestore en un objeto simple: { id, ...datos },
// con las fechas como Date de JavaScript.
function aObjeto(snap) {
  const datos = snap.data()
  for (const clave of ['fecha', 'fechaVto', 'creadoEn']) {
    if (datos[clave] instanceof Timestamp) datos[clave] = datos[clave].toDate()
  }
  return { id: snap.id, ...datos }
}

// ---------------------------------------------------------------------------
// Movimientos
// ---------------------------------------------------------------------------

// Revisa los datos antes de guardarlos. Las reglas de Firestore vuelven a
// controlar lo mismo del lado del servidor, pero validar acá permite mostrar
// un error claro sin esperar la respuesta.
function validarMovimiento(m) {
  if (!TIPOS_MOVIMIENTO.includes(m.tipo)) throw new Error('Tipo de movimiento inválido')
  if (!MONEDAS.includes(m.moneda)) throw new Error('Moneda inválida')
  if (typeof m.monto !== 'number' || Number.isNaN(m.monto)) throw new Error('El monto tiene que ser un número')
  // Solo el ajuste puede ser negativo (cuando tenías menos plata de la que decía la app).
  if (m.tipo !== 'ajuste' && m.monto <= 0) throw new Error('El monto tiene que ser mayor a cero')
  if (!ESTADOS.includes(m.estado)) throw new Error('Estado inválido')
  if (m.estado === 'pendiente' && !m.fechaVto) throw new Error('Un pendiente necesita fecha de vencimiento')
}

// Escucha los movimientos de un rango de fechas. onSnapshot avisa cada vez
// que algo cambia, así la pantalla se actualiza sola.
// Devuelve una función para dejar de escuchar (se llama al salir de la pantalla).
export function escucharMovimientos(uid, { desde, hasta }, alCambiar, alFallar) {
  const q = query(
    col(uid, 'movimientos'),
    where('fecha', '>=', Timestamp.fromDate(desde)),
    where('fecha', '<', Timestamp.fromDate(hasta)),
    orderBy('fecha', 'desc'),
  )
  return onSnapshot(q, (snap) => alCambiar(snap.docs.map(aObjeto)), alFallar)
}

export async function crearMovimiento(uid, datos) {
  const movimiento = {
    concepto: '',
    comentario: '',
    categoriaId: null,
    subcategoriaId: null,
    medioPagoId: null,
    fechaVto: null,
    ...datos,
  }
  validarMovimiento(movimiento)
  const ref = await addDoc(col(uid, 'movimientos'), {
    ...movimiento,
    fecha: Timestamp.fromDate(movimiento.fecha),
    fechaVto: movimiento.fechaVto ? Timestamp.fromDate(movimiento.fechaVto) : null,
    creadoEn: serverTimestamp(), // la hora la pone el servidor, no el celular
  })
  return ref.id
}

export async function actualizarMovimiento(uid, id, cambios) {
  const datos = { ...cambios }
  if (datos.fecha) datos.fecha = Timestamp.fromDate(datos.fecha)
  if (datos.fechaVto) datos.fechaVto = Timestamp.fromDate(datos.fechaVto)
  await updateDoc(docRef(uid, 'movimientos', id), datos)
}

export async function borrarMovimiento(uid, id) {
  await deleteDoc(docRef(uid, 'movimientos', id))
}

// Marcar un pendiente como pagado, confirmando el monto real.
export async function marcarPagado(uid, id, { monto, fecha = new Date() }) {
  await actualizarMovimiento(uid, id, { estado: 'pagado', monto, fecha })
}

// ---------------------------------------------------------------------------
// Categorías (se archivan, nunca se borran: el historial las sigue usando)
// ---------------------------------------------------------------------------

export function escucharCategorias(uid, alCambiar, alFallar) {
  const q = query(col(uid, 'categorias'), orderBy('orden'))
  return onSnapshot(q, (snap) => alCambiar(snap.docs.map(aObjeto)), alFallar)
}

export async function crearCategoria(uid, { nombre, tipo, color = '#5dcaa5', icono = null, orden = 0 }) {
  const ref = await addDoc(col(uid, 'categorias'), {
    nombre,
    tipo, // 'gasto' | 'ingreso'
    color,
    icono,
    orden,
    archivada: false,
    protegida: false,
    subcategorias: [],
  })
  return ref.id
}

export async function actualizarCategoria(uid, id, cambios) {
  await updateDoc(docRef(uid, 'categorias', id), cambios)
}

export async function archivarCategoria(uid, id) {
  await updateDoc(docRef(uid, 'categorias', id), { archivada: true })
}

// ---------------------------------------------------------------------------
// Medios de pago
// ---------------------------------------------------------------------------

export function escucharMediosPago(uid, alCambiar, alFallar) {
  return onSnapshot(col(uid, 'mediosPago'), (snap) => alCambiar(snap.docs.map(aObjeto)), alFallar)
}

export async function crearMedioPago(uid, { nombre, tipo, diaCierre = null, diaVencimiento = null }) {
  if (!TIPOS_MEDIO_PAGO.includes(tipo)) throw new Error('Tipo de medio de pago inválido')
  const ref = await addDoc(col(uid, 'mediosPago'), {
    nombre,
    tipo,
    archivado: false,
    // Cierre y vencimiento solo tienen sentido en las tarjetas de crédito.
    diaCierre: tipo === 'credito' ? diaCierre : null,
    diaVencimiento: tipo === 'credito' ? diaVencimiento : null,
  })
  return ref.id
}

// El tipo no se puede cambiar (cambiaría el saldo de todo el historial):
// solo se edita el nombre y las fechas.
export async function actualizarMedioPago(uid, id, { nombre, diaCierre, diaVencimiento }) {
  const cambios = {}
  if (nombre !== undefined) cambios.nombre = nombre
  if (diaCierre !== undefined) cambios.diaCierre = diaCierre
  if (diaVencimiento !== undefined) cambios.diaVencimiento = diaVencimiento
  await updateDoc(docRef(uid, 'mediosPago', id), cambios)
}

export async function archivarMedioPago(uid, id) {
  await updateDoc(docRef(uid, 'mediosPago', id), { archivado: true })
}

// ---------------------------------------------------------------------------
// Datos del usuario
// ---------------------------------------------------------------------------

// Guarda los últimos valores usados para precargar el formulario la próxima vez.
// merge: true actualiza solo esos campos sin pisar el resto del documento.
export async function guardarUltimaCarga(uid, { tipo, categoriaId, medioPagoId, moneda }) {
  await setDoc(doc(db, 'users', uid), { ultimaCarga: { tipo, categoriaId, medioPagoId, moneda } }, { merge: true })
}
