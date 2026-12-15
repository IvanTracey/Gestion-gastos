// Períodos de las tarjetas (fechas de cierre y vencimiento) y el pago
// de un resumen.
// Es parte de la capa de datos: ver gastosService.js.

import { increment, onSnapshot, setDoc, serverTimestamp, Timestamp, writeBatch } from 'firebase/firestore'
import { db } from '../../firebase/config.js'
import { claveResumen, validarFechasResumen } from '../tarjetas.js'
import { col, docRef, nuevoId, aObjeto } from './base.js'
import { aDocumento } from './movimientos.js'

// ---------------------------------------------------------------------------
// Períodos de las tarjetas
// ---------------------------------------------------------------------------

export function escucharPeriodos(uid, alCambiar, alFallar) {
  return onSnapshot(col(uid, 'periodos'), (snap) => alCambiar(snap.docs.map(aObjeto)), alFallar)
}

// [ref, datos] de un período. `clave`: la del período que se corrige (se
// conserva aunque cambie el mes de vencimiento); null para uno nuevo.
// (También la usa mediosPago.js, al crear una tarjeta con las fechas del próximo resumen.)
export function periodoParaGuardar(uid, medioId, clave, { cierre, vto }) {
  const error = validarFechasResumen(cierre, vto)
  if (error) throw new Error(error)
  return [
    docRef(uid, 'periodos', clave ?? claveResumen(medioId, vto)),
    { medioPagoId: medioId, fechaCierre: Timestamp.fromDate(cierre), fechaVto: Timestamp.fromDate(vto) },
  ]
}

// Guarda las fechas de un período (cargarlas por primera vez o corregirlas).
// Los períodos siguientes repiten estas fechas hasta que se corrija otro.
// merge: no pisa "Ya estaba pagado" si se corrigen las fechas.
export function guardarPeriodo(uid, medioId, clave, fechas) {
  const [ref, datos] = periodoParaGuardar(uid, medioId, clave, fechas)
  return setDoc(ref, datos, { merge: true })
}

// "Ya estaba pagado": un resumen que se pagó antes de usar la app. Lo saca de
// "A pagar" sin registrar un pago (el saldo no cambia).
// `valor` false lo vuelve atrás (el "Deshacer" del aviso).
export function marcarResumenPagadoAntes(uid, periodo, valor = true) {
  const [ref, datos] = periodoParaGuardar(uid, periodo.medioPagoId, periodo.clave, {
    cierre: periodo.cierre,
    vto: periodo.vto,
  })
  return setDoc(ref, { ...datos, pagadoAntes: valor }, { merge: true })
}

// Id fijo de la categoría para las diferencias del resumen (se crea la primera vez).
export const ID_CARGOS_TARJETA = 'g-cargos-tarjeta'

// Paga un resumen (o una parte) en un solo lote:
//   - `gastos`: diferencias que el usuario eligió cargar ("Un gasto que no
//     cargué", "Impuestos y cargos de la tarjeta" u "Otros"). Son compras con
//     la tarjeta dentro del período, así el total del resumen coincide.
//   - `partes`: un "Pago de resumen" por cada parte (pesos, y dólares pagados
//     con dólares o con pesos). Cada uno baja el saldo y dice qué cancela.
// `categorias`: las del usuario (para crear o reactivar la de cargos si hace falta).
export function pagarResumen(uid, { item, partes, medioPagoId, fecha, gastos = [], categorias = [] }) {
  const lote = writeBatch(db)
  const { periodo, medio: tarjeta } = item
  // Las diferencias se fechan dentro del período: el día de cierre, o hoy si todavía no cerró.
  const fechaGasto = periodo.cierre > new Date() ? new Date() : new Date(periodo.cierre.getTime() + 12 * 3600000)

  for (const g of gastos) {
    if (g.categoriaId === ID_CARGOS_TARJETA) {
      const existente = categorias.find((c) => c.id === ID_CARGOS_TARJETA)
      if (!existente) {
        lote.set(docRef(uid, 'categorias', ID_CARGOS_TARJETA), {
          nombre: 'Impuestos y cargos de tarjeta',
          tipo: 'gasto',
          color: '#9aa5a0',
          icono: null,
          orden: 99,
          archivada: false,
          protegida: false,
          usos: 0,
          subcategorias: [],
        })
      } else if (existente.archivada) {
        lote.update(docRef(uid, 'categorias', ID_CARGOS_TARJETA), { archivada: false })
      }
    }
    const documento = aDocumento(
      {
        tipo: 'gasto',
        monto: g.monto,
        moneda: g.moneda,
        fecha: fechaGasto,
        estado: 'pagado',
        concepto: g.concepto ?? '',
        categoriaId: g.categoriaId,
        subcategoriaId: null,
        medioPagoId: tarjeta.id,
        fechaVto: null,
      },
      tarjeta,
    )
    lote.set(docRef(uid, 'movimientos', nuevoId(uid, 'movimientos')), { ...documento, creadoEn: serverTimestamp() })
    lote.update(docRef(uid, 'categorias', g.categoriaId), { usos: increment(1) })
  }

  const concepto = `Resumen ${tarjeta.nombre} · vence ${periodo.vto.toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric' })}`
  for (const p of partes) {
    if (!(p.cubreMonto > 0) || !(p.monto > 0)) continue
    const documento = aDocumento(
      {
        tipo: 'pagoResumen',
        monto: p.monto,
        moneda: p.moneda,
        fecha,
        estado: 'pagado',
        concepto,
        categoriaId: null,
        subcategoriaId: null,
        medioPagoId,
        fechaVto: null,
      },
      null,
    )
    lote.set(docRef(uid, 'movimientos', nuevoId(uid, 'movimientos')), {
      ...documento,
      periodoId: periodo.clave,
      cubreMoneda: p.cubreMoneda,
      cubreMonto: Math.round(p.cubreMonto * 100) / 100,
      creadoEn: serverTimestamp(),
    })
  }
  return lote.commit()
}
