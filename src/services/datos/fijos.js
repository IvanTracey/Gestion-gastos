// Gastos e ingresos fijos: la ficha de cada uno, pagarlos, "este mes no" y terminarlos.
// Es parte de la capa de datos: ver gastosService.js. La lógica (qué vence y
// cuándo) está en ../fijos.js, sin Firebase.

import {
  arrayRemove,
  arrayUnion,
  increment,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import { db } from '../../firebase/config.js'
import { cambiosAlTerminar, validarFijo } from '../fijos.js'
import { col, docRef, nuevoId, aObjeto } from './base.js'
import { aDocumento } from './movimientos.js'

const montosADocumento = (montos) => montos.map((m) => ({ desde: Timestamp.fromDate(m.desde), monto: m.monto }))

export function escucharFijos(uid, alCambiar, alFallar) {
  return onSnapshot(col(uid, 'fijos'), (snap) => alCambiar(snap.docs.map(aObjeto)), alFallar)
}

// Los movimientos que cubren un vencimiento de un fijo (pagados, o agendados
// aparte), desde `desde`. Firestore indexa solo `fijo.fecha`: no hace falta un
// índice nuevo. Con esto se sabe qué vencimientos ya están hechos.
export function escucharMovimientosDeFijos(uid, desde, alCambiar, alFallar) {
  const q = query(col(uid, 'movimientos'), where('fijo.fecha', '>=', Timestamp.fromDate(desde)))
  return onSnapshot(q, (snap) => alCambiar(snap.docs.map(aObjeto)), alFallar)
}

// El movimiento que paga (o cobra) un vencimiento, listo para el lote.
function movimientoDePago(item, { monto, fecha, medio, yaEnSaldo = false }) {
  return aDocumento(
    {
      tipo: item.tipo,
      monto,
      moneda: item.moneda,
      fecha,
      estado: 'pagado',
      concepto: item.fijo.concepto ?? '',
      categoriaId: item.fijo.categoriaId,
      subcategoriaId: item.fijo.subcategoriaId ?? null,
      medioPagoId: medio.id,
      fechaVto: item.fechaVto, // cuándo vencía (dato histórico, como al marcar un agendado)
      fijo: { id: item.fijo.id, fecha: item.fechaVto },
      ...(yaEnSaldo && { yaEnSaldo: true }),
    },
    medio,
  )
}

// Crea un fijo. En el mismo lote, si hace falta:
//   - `pagado` ({ medio, fecha }): el primer vencimiento ya está pagado (por
//     ejemplo, "pagué el gimnasio hoy y se repite"): se guarda ese pago.
//   - `reemplaza`: algo agendado a mano que era este mismo fijo (se borra: lo
//     reemplaza el vencimiento del fijo).
// Devuelve { id, movId, listo }.
export function crearFijo(uid, datos, { pagado = null, reemplaza = null } = {}) {
  const error = validarFijo(datos)
  if (error) throw new Error(error)
  const id = nuevoId(uid, 'fijos')
  const ficha = {
    tipo: datos.tipo,
    concepto: datos.concepto ?? '',
    categoriaId: datos.categoriaId,
    subcategoriaId: datos.subcategoriaId ?? null,
    moneda: datos.moneda,
    aproximado: Boolean(datos.aproximado),
    frecuencia: datos.frecuencia,
    desde: datos.desde,
    hasta: null,
    montos: [{ desde: datos.desde, monto: datos.monto }],
    omitidos: [],
  }
  // Con tarjeta de crédito: se registra solo en su resumen (ver fijos.js).
  if (datos.medioPagoId) ficha.medioPagoId = datos.medioPagoId
  const lote = writeBatch(db)
  lote.set(docRef(uid, 'fijos', id), {
    ...ficha,
    desde: Timestamp.fromDate(ficha.desde),
    montos: montosADocumento(ficha.montos),
    creadoEn: serverTimestamp(),
  })
  let movId = null
  if (pagado) {
    movId = nuevoId(uid, 'movimientos')
    const item = { tipo: ficha.tipo, moneda: ficha.moneda, fechaVto: ficha.desde, fijo: { ...ficha, id } }
    lote.set(docRef(uid, 'movimientos', movId), {
      ...movimientoDePago(item, { monto: datos.monto, ...pagado }),
      creadoEn: serverTimestamp(),
    })
  }
  if (reemplaza) lote.delete(docRef(uid, 'movimientos', reemplaza.id))
  // Un fijo cuenta como un uso de su categoría (lo agendado que reemplaza ya lo contaba).
  if (reemplaza?.categoriaId !== datos.categoriaId) {
    lote.update(docRef(uid, 'categorias', datos.categoriaId), { usos: increment(1) })
    if (reemplaza?.categoriaId) lote.update(docRef(uid, 'categorias', reemplaza.categoriaId), { usos: increment(-1) })
  }
  return { id, movId, listo: lote.commit() }
}

// "Deshacer" justo después de crear un fijo: lo borra (con su primer pago, si
// se cargó) y vuelve a poner lo agendado que había reemplazado.
export function deshacerFijo(uid, { id, movId, categoriaId, reemplazado = null }) {
  const lote = writeBatch(db)
  lote.delete(docRef(uid, 'fijos', id))
  if (movId) lote.delete(docRef(uid, 'movimientos', movId))
  if (reemplazado) {
    const datos = { ...reemplazado }
    delete datos.id
    for (const clave of ['fecha', 'fechaVto', 'creadoEn'])
      if (datos[clave] instanceof Date) datos[clave] = Timestamp.fromDate(datos[clave])
    lote.set(docRef(uid, 'movimientos', reemplazado.id), datos)
  }
  if (reemplazado?.categoriaId !== categoriaId) {
    lote.update(docRef(uid, 'categorias', categoriaId), { usos: increment(-1) })
    if (reemplazado?.categoriaId)
      lote.update(docRef(uid, 'categorias', reemplazado.categoriaId), { usos: increment(1) })
  }
  return lote.commit()
}

// Paga (o cobra) uno o varios vencimientos de un fijo, en un solo lote.
//   - `item`: el vencimiento que se paga, con `monto` (lo que se pagó de verdad).
//   - `otros`: otros vencidos del mismo fijo que se pagan juntos (cada uno con
//     el monto que tenía y la fecha en que vencía, con el mismo medio).
//   - `montos`: el historial nuevo de montos (o null si no cambia). Lo arma la
//     pantalla: en un aproximado, lo último pagado; en uno fijo, si el usuario
//     dijo que el monto cambió.
// Devuelve { ids, listo } (ids: los movimientos nuevos, para "Deshacer").
export function pagarFijo(uid, item, { monto, fecha, medio, otros = [], montos = null, yaEnSaldo = false }) {
  const lote = writeBatch(db)
  const pagos = [
    [item, { monto, fecha, medio, yaEnSaldo }],
    ...otros.map((o) => [o, { monto: o.monto, fecha: o.fechaVto, medio, yaEnSaldo: o.yaEnSaldo }]),
  ]
  const ids = pagos.map(([vencimiento, datos]) => {
    const id = nuevoId(uid, 'movimientos')
    lote.set(docRef(uid, 'movimientos', id), {
      ...movimientoDePago(vencimiento, datos),
      creadoEn: serverTimestamp(),
    })
    return id
  })
  lote.update(docRef(uid, 'categorias', item.fijo.categoriaId), { usos: increment(ids.length) })
  if (montos) lote.update(docRef(uid, 'fijos', item.fijo.id), { montos: montosADocumento(montos) })
  return { ids, listo: lote.commit() }
}

// "Deshacer" un pago: borra los movimientos y vuelve el historial de montos como estaba.
export function deshacerPagoFijo(uid, { ids, fijo, montosAntes = null }) {
  const lote = writeBatch(db)
  for (const id of ids) lote.delete(docRef(uid, 'movimientos', id))
  lote.update(docRef(uid, 'categorias', fijo.categoriaId), { usos: increment(-ids.length) })
  if (montosAntes) lote.update(docRef(uid, 'fijos', fijo.id), { montos: montosADocumento(montosAntes) })
  return lote.commit()
}

// "Este mes no" (o "Ninguno corresponde" con varios): esos vencimientos dejan de aparecer.
// `volver` true los devuelve (el "Deshacer").
export function omitirVencimientos(uid, fijoId, claves, volver = false) {
  return updateDoc(docRef(uid, 'fijos', fijoId), { omitidos: (volver ? arrayRemove : arrayUnion)(...claves) })
}

// Los campos de una ficha, con las fechas como las guarda Firestore.
export function camposDeFicha(cambios) {
  const datos = { ...cambios }
  for (const clave of ['desde', 'hasta', 'pausadoDesde'])
    if (datos[clave] instanceof Date) datos[clave] = Timestamp.fromDate(datos[clave])
  if (datos.montos) datos.montos = montosADocumento(datos.montos)
  return datos
}

// Guarda cambios en una ficha: editar, pausar, reanudar o terminar (los arman
// las funciones de ../fijos.js). Si cambia la categoría, mueve su uso.
export function cambiarFijo(uid, fijo, cambios) {
  const lote = writeBatch(db)
  lote.update(docRef(uid, 'fijos', fijo.id), camposDeFicha(cambios))
  if (cambios.categoriaId && cambios.categoriaId !== fijo.categoriaId) {
    lote.update(docRef(uid, 'categorias', fijo.categoriaId), { usos: increment(-1) })
    lote.update(docRef(uid, 'categorias', cambios.categoriaId), { usos: increment(1) })
  }
  return lote.commit()
}

// Para "Deshacer" un cambio: los mismos campos, como estaban.
const VACIOS = { hasta: null, pausadoDesde: null, medioPagoId: null, subcategoriaId: null, concepto: '' }
export const comoEstaba = (fijo, cambios) =>
  Object.fromEntries(Object.keys(cambios).map((clave) => [clave, fijo[clave] ?? VACIOS[clave]]))

// "Dejar de repetir" desde un vencimiento (ese ya no va). Si el fijo no llegó a
// usarse, se borra la ficha. Devuelve { borrado, listo, deshacer }.
export function dejarDeRepetir(uid, fijo, fecha) {
  const cambios = cambiosAlTerminar(fijo, fecha)
  if (!cambios) return { borrado: true, listo: borrarFijo(uid, fijo), deshacer: () => restaurarFijo(uid, fijo) }
  return {
    borrado: false,
    listo: cambiarFijo(uid, fijo, cambios),
    deshacer: () => cambiarFijo(uid, fijo, comoEstaba(fijo, cambios)),
  }
}

// Los movimientos que pagaron (o cobraron) un fijo, para ver su historial.
export function escucharPagosDeFijo(uid, fijoId, alCambiar, alFallar) {
  const q = query(col(uid, 'movimientos'), where('fijo.id', '==', fijoId))
  return onSnapshot(q, (snap) => alCambiar(snap.docs.map(aObjeto)), alFallar)
}

// Borra una ficha que no llegó a usarse. `restaurarFijo` la vuelve a escribir ("Deshacer").
export function borrarFijo(uid, fijo) {
  const lote = writeBatch(db)
  lote.delete(docRef(uid, 'fijos', fijo.id))
  lote.update(docRef(uid, 'categorias', fijo.categoriaId), { usos: increment(-1) })
  return lote.commit()
}

export function restaurarFijo(uid, fijo) {
  const datos = camposDeFicha(fijo)
  delete datos.id
  if (fijo.creadoEn instanceof Date) datos.creadoEn = Timestamp.fromDate(fijo.creadoEn)
  const lote = writeBatch(db)
  lote.set(docRef(uid, 'fijos', fijo.id), datos)
  lote.update(docRef(uid, 'categorias', fijo.categoriaId), { usos: increment(1) })
  return lote.commit()
}

// Registra los cargos de los fijos con tarjeta que ya vencieron (ver
// cargosARegistrar). En una TRANSACCIÓN: lee del servidor si cada cargo ya
// existe y crea solo los que faltan. Como el id es fijo, si el celular y la
// compu lo intentan a la vez, uno de los dos no crea nada. Necesita conexión.
// Devuelve { nuevos, existentes } (ids).
export function registrarCargos(uid, cargos) {
  return runTransaction(db, async (t) => {
    const refs = cargos.map((c) => docRef(uid, 'movimientos', c.id))
    const snaps = await Promise.all(refs.map((r) => t.get(r)))
    const nuevos = []
    const existentes = []
    const usos = {}
    cargos.forEach((c, i) => {
      if (snaps[i].exists()) return existentes.push(c.id)
      t.set(refs[i], { ...aDocumento(c.datos, c.medio), creadoEn: serverTimestamp() })
      usos[c.datos.categoriaId] = (usos[c.datos.categoriaId] ?? 0) + 1
      nuevos.push(c)
    })
    for (const [categoriaId, n] of Object.entries(usos))
      t.update(docRef(uid, 'categorias', categoriaId), { usos: increment(n) })
    return { nuevos, existentes }
  })
}

// El historial de montos, como lo guarda Firestore (para crearMovimiento al
// cargar con "+" el pago de un fijo).
export { montosADocumento }
