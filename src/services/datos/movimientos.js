// Movimientos: escuchar, crear, editar, borrar, marcar como pagado,
// saldo (calculado en el servidor) y ajuste de saldo.
// Es parte de la capa de datos: ver gastosService.js.

import {
  deleteField,
  getAggregateFromServer,
  increment,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  sum,
  Timestamp,
  updateDoc,
  waitForPendingWrites,
  where,
  writeBatch,
} from 'firebase/firestore'
import { db } from '../../firebase/config.js'
import { calcularImpactoSaldo, diferenciaAjuste } from '../calculos.js'
import { esFutura } from '../formato.js'
import { col, docRef, docUsuario, nuevoId, aObjeto, TIPOS_MOVIMIENTO, MONEDAS, ESTADOS } from './base.js'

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
  if (m.tipo === 'gasto' && m.estado === 'pagado' && !m.medioPagoId) throw new Error('Elegí con qué pagaste')
  // Descuento de la tarjeta (PR #18): siempre ya aplicado y en una tarjeta.
  if (m.tipo === 'descuento' && (m.estado !== 'pagado' || !m.medioPagoId))
    throw new Error('Un descuento tiene que estar en una tarjeta')
  // Lo pagado (o cobrado) ya pasó: hoy o antes. Lo que es a futuro se agenda como pendiente.
  if (m.estado === 'pagado' && esFutura(m.fecha))
    throw new Error('La fecha no puede ser futura. Si es más adelante, agendalo.')
}

// Arma el documento tal como se guarda: fechas como Timestamp e impactoSaldo
// calculado según el tipo del medio de pago.
// (También la usa periodos.js, para el pago de resumen.)
export function aDocumento(movimiento, medio) {
  validarMovimiento(movimiento)
  return {
    ...movimiento,
    fecha: Timestamp.fromDate(movimiento.fecha),
    fechaVto: movimiento.fechaVto ? Timestamp.fromDate(movimiento.fechaVto) : null,
    impactoSaldo: calcularImpactoSaldo(movimiento, medio),
  }
}

// Datos para actualizar un movimiento existente: el documento final (validado
// y con el impactoSaldo recalculado) sin los campos que no se reescriben.
// `comentario` existió en las primeras versiones; al editar se borra (las
// reglas ya no lo aceptan).
function aActualizacion(movimiento, medio) {
  const final = { ...movimiento }
  delete final.id // es la dirección del documento
  delete final.creadoEn // queda como estaba
  delete final.impactoSaldo // se vuelve a calcular
  delete final.comentario
  return { ...aDocumento(final, medio), comentario: deleteField() }
}

// Escucha los movimientos de un rango de fechas. onSnapshot avisa cada vez
// que algo cambia, así la pantalla se actualiza sola.
// `alCambiar(movimientos, { confirmado })`: confirmado es true cuando el
// servidor ya tiene todos los cambios (no quedan escrituras esperando en el
// celular). Inicio lo usa para saber cuándo volver a pedir el saldo.
// Devuelve una función para dejar de escuchar (se llama al salir de la pantalla).
export function escucharMovimientos(uid, { desde, hasta }, alCambiar, alFallar) {
  const q = query(
    col(uid, 'movimientos'),
    where('fecha', '>=', Timestamp.fromDate(desde)),
    where('fecha', '<', Timestamp.fromDate(hasta)),
    orderBy('fecha', 'desc'),
  )
  // includeMetadataChanges: también avisa cuando una escritura pasa de
  // "guardada en el celular" a "confirmada por el servidor".
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => alCambiar(snap.docs.map(aObjeto), { confirmado: !snap.metadata.hasPendingWrites }),
    alFallar,
  )
}

// Todos los pendientes, de cualquier mes: así no se pierden los vencidos.
export function escucharPendientes(uid, alCambiar, alFallar) {
  const q = query(col(uid, 'movimientos'), where('estado', '==', 'pendiente'))
  return onSnapshot(q, (snap) => alCambiar(snap.docs.map(aObjeto)), alFallar)
}

// Saldo por moneda: Firestore suma el impactoSaldo de todos los movimientos
// en el servidor, sin descargarlos (cuesta 1 lectura cada 1000 movimientos).
// No funciona sin conexión: en ese caso la promesa falla.
export async function obtenerSaldos(uid) {
  const saldoDe = async (moneda) => {
    const q = query(col(uid, 'movimientos'), where('moneda', '==', moneda))
    const snap = await getAggregateFromServer(q, { saldo: sum('impactoSaldo') })
    return snap.data().saldo ?? 0
  }
  const [ARS, USD] = await Promise.all([saldoDe('ARS'), saldoDe('USD')])
  return { ARS, USD }
}

// ---------------------------------------------------------------------------
// Ajuste de saldo
// ---------------------------------------------------------------------------

// Cuánto hay que ajustar para que el saldo de la app sea el real.
// `reales`: { ARS, USD } con el saldo real de cada moneda, o null en la que no
// se ajusta. Devuelve { actuales, diferencias } (diferencias en 0 = sin cambios).
//
// Necesita conexión: la diferencia se calcula contra el saldo del SERVIDOR.
// Antes de pedirlo esperamos a que se suba lo que quedó guardado solo en el
// celular; si no, el saldo estaría atrasado y el ajuste saldría mal.
export async function calcularAjuste(uid, reales) {
  let reloj
  const tiempo = new Promise((_, rechazar) => {
    reloj = setTimeout(
      () => rechazar(new Error('Todavía hay cambios sin subir. Revisá tu conexión y probá de nuevo.')),
      8000,
    )
  })
  try {
    await Promise.race([waitForPendingWrites(db), tiempo])
  } finally {
    clearTimeout(reloj)
  }
  const actuales = await obtenerSaldos(uid)
  const diferencias = {}
  for (const moneda of MONEDAS) {
    diferencias[moneda] =
      reales[moneda] === null || reales[moneda] === undefined ? 0 : diferenciaAjuste(reales[moneda], actuales[moneda])
  }
  return { actuales, diferencias }
}

// Guarda un movimiento "Ajuste" por cada moneda con diferencia (puede ser
// negativa). No tiene categoría, medio ni estado visible. Espera al servidor:
// se usa con conexión (ver calcularAjuste).
// `terminarBienvenida`: en el primer ingreso, además marca el paso como hecho.
export function registrarAjustes(uid, diferencias, { terminarBienvenida = false } = {}) {
  const lote = writeBatch(db)
  for (const moneda of MONEDAS) {
    const monto = diferencias[moneda]
    if (!monto) continue
    const documento = aDocumento(
      {
        tipo: 'ajuste',
        monto,
        moneda,
        fecha: new Date(),
        estado: 'pagado',
        concepto: '',
        categoriaId: null,
        subcategoriaId: null,
        medioPagoId: null,
        fechaVto: null,
      },
      null,
    )
    lote.set(docRef(uid, 'movimientos', nuevoId(uid, 'movimientos')), { ...documento, creadoEn: serverTimestamp() })
  }
  if (terminarBienvenida) lote.set(docUsuario(uid), { cargoSaldo: true }, { merge: true })
  return lote.commit()
}

// Guarda un movimiento. En el mismo lote:
// - suma 1 al uso de la categoría (para mostrar primero las más usadas), y
// - recuerda los últimos valores elegidos, para precargar el formulario.
// `medio` es el medio de pago elegido (hace falta su tipo para el impactoSaldo).
// Devuelve { id, listo } (ver "escrituras optimistas" arriba).
export function crearMovimiento(uid, datos, { medio = null } = {}) {
  const movimiento = {
    concepto: '',
    categoriaId: null,
    subcategoriaId: null,
    medioPagoId: null,
    fechaVto: null,
    ...datos,
  }
  const documento = aDocumento(movimiento, medio)

  const id = nuevoId(uid, 'movimientos')
  const lote = writeBatch(db)
  lote.set(docRef(uid, 'movimientos', id), { ...documento, creadoEn: serverTimestamp() })

  if (movimiento.categoriaId) {
    lote.update(docRef(uid, 'categorias', movimiento.categoriaId), { usos: increment(1) })
  }
  if (movimiento.tipo === 'gasto' || movimiento.tipo === 'ingreso') {
    // merge: true actualiza solo estos campos sin pisar el resto del documento.
    // Se guarda por tipo, así al pasar a "Ingreso" no aparece una categoría de gastos.
    lote.set(
      docUsuario(uid),
      {
        ultimaCarga: {
          tipo: movimiento.tipo,
          moneda: movimiento.moneda,
          porTipo: {
            // Un movimiento agendado no tiene medio de pago: en ese caso no
            // pisamos el último medio usado (merge conserva lo que no se manda).
            [movimiento.tipo]: movimiento.medioPagoId
              ? { categoriaId: movimiento.categoriaId, medioPagoId: movimiento.medioPagoId }
              : { categoriaId: movimiento.categoriaId },
          },
        },
      },
      { merge: true },
    )
  }
  return { id, listo: lote.commit() }
}

// Borrar un movimiento (también lo usa "Deshacer" justo después de guardar).
// Descuenta 1 al uso de la categoría, para que el orden del formulario siga
// reflejando lo que de verdad usás.
export async function borrarMovimiento(uid, id, categoriaId = null) {
  const lote = writeBatch(db)
  lote.delete(docRef(uid, 'movimientos', id))
  if (categoriaId) lote.update(docRef(uid, 'categorias', categoriaId), { usos: increment(-1) })
  await lote.commit()
}

export const deshacerMovimiento = borrarMovimiento

// "Deshacer" después de borrar: vuelve a escribir el movimiento tal como
// estaba (mismo id, mismo impactoSaldo) y devuelve el uso a su categoría.
// `comentario` (campo viejo) no se restaura: las reglas ya no lo aceptan.
export function restaurarMovimiento(uid, mov) {
  const datos = { ...mov }
  delete datos.id
  delete datos.comentario
  for (const clave of ['fecha', 'fechaVto', 'fechaCierre', 'creadoEn']) {
    if (datos[clave] instanceof Date) datos[clave] = Timestamp.fromDate(datos[clave])
  }
  const lote = writeBatch(db)
  lote.set(docRef(uid, 'movimientos', mov.id), datos)
  if (mov.categoriaId) lote.update(docRef(uid, 'categorias', mov.categoriaId), { usos: increment(1) })
  return lote.commit()
}

// Editar: recibe el movimiento original completo y los cambios, porque el
// impactoSaldo se recalcula con el resultado final. Todo se puede cambiar,
// incluso el tipo (gasto ↔ ingreso).
// En el mismo lote, si cambió la categoría, se pasa el "uso" de la vieja a la
// nueva (el contador que ordena las más usadas en el formulario).
// Escritura optimista: devuelve la promesa sin esperarla; los datos se validan
// antes, así un error se ve al instante.
export function actualizarMovimiento(uid, original, cambios, { medio = null } = {}) {
  const datos = aActualizacion({ ...original, ...cambios }, medio)
  const lote = writeBatch(db)
  lote.update(docRef(uid, 'movimientos', original.id), datos)
  const antes = original.categoriaId
  const despues = datos.categoriaId
  if (antes !== despues) {
    if (antes) lote.update(docRef(uid, 'categorias', antes), { usos: increment(-1) })
    if (despues) lote.update(docRef(uid, 'categorias', despues), { usos: increment(1) })
  }
  return lote.commit()
}

// Marcar un pendiente como pagado (o cobrado): se confirma el monto real, el
// medio de pago y la fecha, que pasa a ser la del pago. La fecha de
// vencimiento se conserva como dato histórico.
// Escritura optimista: devuelve la promesa sin esperarla (ver arriba).
// Los datos se validan antes de devolverla, así un error se ve al instante.
export function marcarPagado(uid, movimiento, { monto, fecha = new Date(), medio }) {
  const final = { ...movimiento, estado: 'pagado', monto, fecha, medioPagoId: medio?.id ?? null }
  const datos = aActualizacion(final, medio) // valida: si algo está mal, el error sale acá mismo
  return updateDoc(docRef(uid, 'movimientos', movimiento.id), datos)
}
