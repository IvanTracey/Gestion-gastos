// Períodos de las tarjetas (fechas de cierre y vencimiento) y el pago
// de un resumen.
// Es parte de la capa de datos: ver gastosService.js.

import { increment, onSnapshot, setDoc, serverTimestamp, Timestamp, writeBatch } from 'firebase/firestore'
import { db } from '../../firebase/config.js'
import { claveResumen, repartirPago, validarFechasResumen } from '../tarjetas.js'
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

// Diferencias con el resumen del banco, en el mismo lote que el pago o la
// confirmación. Todas son movimientos con la tarjeta, fechados dentro del
// período (el día de cierre, o hoy si todavía no cerró), así el resumen da justo:
//   - `gastos`: "Un gasto que no cargué", "Impuestos y cargos" u "Otros".
//   - `descuentos` (PR #18): "Un descuento o reintegro", con concepto y
//     categoría opcionales. Resta del resumen (y de su categoría, si tiene).
// `categorias`: las del usuario (para crear o reactivar la de cargos si hace falta).
function agregarDiferencias(lote, uid, { tarjeta, periodo, gastos = [], descuentos = [], categorias = [] }) {
  const fecha = periodo.cierre > new Date() ? new Date() : new Date(periodo.cierre.getTime() + 12 * 3600000)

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
        fecha,
        estado: 'pagado',
        concepto: g.concepto ?? '',
        categoriaId: g.categoriaId,
        subcategoriaId: g.subcategoriaId ?? null,
        medioPagoId: tarjeta.id,
        fechaVto: null,
      },
      tarjeta,
    )
    lote.set(docRef(uid, 'movimientos', nuevoId(uid, 'movimientos')), { ...documento, creadoEn: serverTimestamp() })
    lote.update(docRef(uid, 'categorias', g.categoriaId), { usos: increment(1) })
  }

  for (const d of descuentos) {
    const documento = aDocumento(
      {
        tipo: 'descuento',
        monto: d.monto,
        moneda: d.moneda,
        fecha,
        estado: 'pagado',
        concepto: d.concepto ?? '',
        categoriaId: d.categoriaId ?? null,
        subcategoriaId: d.subcategoriaId ?? null,
        medioPagoId: tarjeta.id,
        fechaVto: null,
      },
      tarjeta,
    )
    lote.set(docRef(uid, 'movimientos', nuevoId(uid, 'movimientos')), { ...documento, creadoEn: serverTimestamp() })
  }
}

// Confirma un resumen con lo que dice el del banco (PR #18), en un solo lote:
// las diferencias que el usuario eligió cargar y, en el período, el total del
// banco y la parte que era saldo anterior. "Modificar" usa lo mismo.
export function confirmarResumen(
  uid,
  { item, totalBanco, saldoAnterior, gastos = [], descuentos = [], categorias = [] },
) {
  const lote = writeBatch(db)
  const { periodo, medio: tarjeta } = item
  agregarDiferencias(lote, uid, { tarjeta, periodo, gastos, descuentos, categorias })
  const [ref, datos] = periodoParaGuardar(uid, tarjeta.id, periodo.clave, { cierre: periodo.cierre, vto: periodo.vto })
  const montos = (x) => ({ ARS: Math.round(x.ARS * 100) / 100, USD: Math.round(x.USD * 100) / 100 })
  lote.set(
    ref,
    { ...datos, totalBanco: montos(totalBanco), saldoAnterior: montos(saldoAnterior), confirmadoEn: serverTimestamp() },
    { merge: true },
  )
  return lote.commit()
}

// Paga un resumen (o una parte) en un solo lote:
//   - las diferencias (`gastos` y `descuentos`, ver agregarDiferencias).
//   - `partes`: un "Pago de resumen" por cada parte (pesos, y dólares pagados
//     con dólares o con pesos). Cada uno baja el saldo y dice qué cancela.
//     Si el item trae `anteriores` (saldo anterior sin pagar, PR #18), lo que
//     cancela se reparte del más viejo al más nuevo: un pago por resumen.
export function pagarResumen(uid, { item, partes, medioPagoId, fecha, gastos = [], descuentos = [], categorias = [] }) {
  const lote = writeBatch(db)
  const { periodo, medio: tarjeta } = item
  agregarDiferencias(lote, uid, { tarjeta, periodo, gastos, descuentos, categorias })

  // Del más viejo al más nuevo; el último (este) se lleva lo que sobre.
  const resumenes = [...(item.anteriores ?? []), { periodo, montos: item.soloEste ?? item.montos }]
  const fechaCorta = (f) => f.toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric' })
  for (const parte of partes) {
    if (!(parte.cubreMonto > 0) || !(parte.monto > 0)) continue
    for (const p of repartirPago(resumenes, parte)) {
      if (!(p.cubreMonto > 0) || !(p.monto > 0)) continue
      const documento = aDocumento(
        {
          tipo: 'pagoResumen',
          monto: p.monto,
          moneda: p.moneda,
          fecha,
          estado: 'pagado',
          concepto: `Resumen ${tarjeta.nombre} · vence ${fechaCorta(p.periodo.vto)}`,
          categoriaId: null,
          subcategoriaId: null,
          medioPagoId,
          fechaVto: null,
          ...(parte.yaEnSaldo && { yaEnSaldo: true }),
        },
        null,
      )
      lote.set(docRef(uid, 'movimientos', nuevoId(uid, 'movimientos')), {
        ...documento,
        periodoId: p.periodo.clave,
        cubreMoneda: p.cubreMoneda,
        cubreMonto: Math.round(p.cubreMonto * 100) / 100,
        creadoEn: serverTimestamp(),
      })
    }
  }
  return lote.commit()
}
