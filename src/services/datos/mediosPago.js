// Medios de pago: efectivo, dinero en cuenta o tarjeta de crédito.
// Es parte de la capa de datos: ver gastosService.js.

import { increment, onSnapshot, Timestamp, updateDoc, writeBatch } from 'firebase/firestore'
import { db } from '../../firebase/config.js'
import { col, docRef, nuevoId, aObjeto, validarNombre, TIPOS_MEDIO_PAGO } from './base.js'
import { periodoParaGuardar } from './periodos.js'

// ---------------------------------------------------------------------------
// Medios de pago
// ---------------------------------------------------------------------------

export function escucharMediosPago(uid, alCambiar, alFallar) {
  return onSnapshot(col(uid, 'mediosPago'), (snap) => alCambiar(snap.docs.map(aObjeto)), alFallar)
}

// Crea un medio de pago. En las tarjetas de crédito se pueden cargar las
// fechas del próximo resumen (`proximoResumen: { cierre, vto }`): se guarda
// el período en el mismo lote. Si no, quedan para después ("Lo cargo después").
export function crearMedioPago(uid, { nombre, tipo, proximoResumen = null }) {
  if (!TIPOS_MEDIO_PAGO.includes(tipo)) throw new Error('Tipo de medio de pago inválido')
  const datos = {
    nombre: validarNombre(nombre),
    tipo,
    archivado: false,
    // Días de cierre y vencimiento: solo los tienen las tarjetas viejas
    // (antes de los períodos). Las nuevas usan la colección `periodos`.
    diaCierre: null,
    diaVencimiento: null,
  }
  const id = nuevoId(uid, 'mediosPago')
  const lote = writeBatch(db)
  lote.set(docRef(uid, 'mediosPago', id), datos)
  if (tipo === 'credito' && proximoResumen) {
    lote.set(...periodoParaGuardar(uid, id, null, proximoResumen))
  }
  return { id, listo: lote.commit() }
}

// Solo se edita el nombre: el tipo no se puede cambiar (cambiaría el saldo de
// todo el historial) y las fechas de las tarjetas se manejan por período.
export function actualizarMedioPago(uid, medio, { nombre }) {
  return updateDoc(docRef(uid, 'mediosPago', medio.id), { nombre: validarNombre(nombre) })
}

// Quitar: si nunca se usó se borra; si se usó, se archiva.
// `planFijos`: qué hacer con los fijos de esa tarjeta (ver planQuitarTarjeta). Va
// todo en el mismo lote: o se guarda completo o no se guarda nada, así nunca
// queda un fijo cargándose en una tarjeta que ya no está.
export function quitarMedioPago(uid, medio, usos, planFijos = []) {
  const ref = docRef(uid, 'mediosPago', medio.id)
  const lote = writeBatch(db)
  if (usos > 0) lote.update(ref, { archivado: true })
  else lote.delete(ref)
  for (const { fijo, borrar, cambios } of planFijos) {
    const refFijo = docRef(uid, 'fijos', fijo.id)
    if (borrar) {
      lote.delete(refFijo)
      lote.update(docRef(uid, 'categorias', fijo.categoriaId), { usos: increment(-1) })
    } else {
      lote.update(refFijo, cambios.hasta ? { ...cambios, hasta: Timestamp.fromDate(cambios.hasta) } : cambios)
    }
  }
  return lote.commit()
}

export function reactivarMedioPago(uid, id) {
  return updateDoc(docRef(uid, 'mediosPago', id), { archivado: false })
}
