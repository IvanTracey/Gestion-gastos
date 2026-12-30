// Movimientos: escuchar, crear, editar, borrar, marcar como pagado,
// saldo (calculado en el servidor) y ajuste de saldo.
// Es parte de la capa de datos: ver gastosService.js.

import {
  deleteField,
  getAggregateFromServer,
  getDocsFromServer,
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
import { armarCuotas, validarCuotas } from '../cuotas.js'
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
  // Excepción: las cuotas de una compra (PR #20). La compra ya pasó; las cuotas
  // 2, 3… llevan la fecha del mes en que caen, para entrar en su resumen.
  if (m.compra) {
    if (m.tipo !== 'gasto' || m.estado !== 'pagado') throw new Error('Solo un gasto con tarjeta va en cuotas')
    if (esFutura(m.compra.fecha)) throw new Error('La fecha de la compra no puede ser futura.')
  } else if (m.estado === 'pagado' && esFutura(m.fecha))
    throw new Error('La fecha no puede ser futura. Si es más adelante, agendalo.')
  // Pago (o cobro) de un fijo: dice qué vencimiento cubre.
  if (m.fijo && (!['gasto', 'ingreso'].includes(m.tipo) || !m.fijo.id || !(m.fijo.fecha instanceof Date)))
    throw new Error('Solo un gasto o un ingreso puede ser de un fijo')
}

// Fechas que van dentro de otros campos (cuotas y fijos), de Date a Timestamp.
function fechasInternas(datos) {
  if (datos.compra?.fecha instanceof Date)
    datos.compra = { ...datos.compra, fecha: Timestamp.fromDate(datos.compra.fecha) }
  if (datos.fijo?.fecha instanceof Date) datos.fijo = { ...datos.fijo, fecha: Timestamp.fromDate(datos.fijo.fecha) }
  return datos
}

// Arma el documento tal como se guarda: fechas como Timestamp e impactoSaldo
// calculado según el tipo del medio de pago.
// (También la usa periodos.js, para el pago de resumen.)
export function aDocumento(movimiento, medio) {
  validarMovimiento(movimiento)
  const documento = {
    ...movimiento,
    fecha: Timestamp.fromDate(movimiento.fecha),
    fechaVto: movimiento.fechaVto ? Timestamp.fromDate(movimiento.fechaVto) : null,
    impactoSaldo: calcularImpactoSaldo(movimiento, medio),
  }
  return fechasInternas(documento)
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
  // "Ya estaba en el saldo" solo vale para algo pagado y que no sea con tarjeta.
  // Si dejó de valer (se editó, o se deshizo el pago), el campo se saca.
  if (final.estado !== 'pagado' || medio?.tipo === 'credito') delete final.yaEnSaldo
  if (!final.yaEnSaldo) delete final.yaEnSaldo
  const datos = { ...aDocumento(final, medio), comentario: deleteField() }
  if (movimiento.yaEnSaldo !== undefined && !final.yaEnSaldo) datos.yaEnSaldo = deleteField()
  return datos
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
// Además anota desde cuándo vale el saldo de cada moneda que se cargó
// (`saldoDesde`), aunque no haya diferencia: con eso se sabe si algo que se carga
// después es de antes (ver anteriorAlSaldo). `reales`: lo que escribió el usuario.
export function registrarAjustes(uid, diferencias, reales) {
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
  const saldoDesde = {}
  for (const moneda of MONEDAS) if (reales[moneda] !== null) saldoDesde[moneda] = Timestamp.now()
  lote.set(docUsuario(uid), { cargoSaldo: true, saldoDesde }, { merge: true })
  return lote.commit()
}

// Guarda un movimiento. En el mismo lote:
// - suma 1 al uso de la categoría (para mostrar primero las más usadas), y
// - recuerda los últimos valores elegidos, para precargar el formulario.
// `medio` es el medio de pago elegido (hace falta su tipo para el impactoSaldo).
// Devuelve { id, listo } (ver "escrituras optimistas" arriba).
// `montosFijo` ({ id, montos }): si es el pago de un fijo cargado con "+" y
// cambió su monto, el historial nuevo de la ficha (en el mismo lote).
export function crearMovimiento(uid, datos, { medio = null, montosFijo = null } = {}) {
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
  if (montosFijo) {
    lote.update(docRef(uid, 'fijos', montosFijo.id), {
      montos: montosFijo.montos.map((m) => ({ desde: Timestamp.fromDate(m.desde), monto: m.monto })),
    })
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
  fechasInternas(datos)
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
// `montosFijo` ({ id, montos }): el pago de un fijo cuyo monto se actualiza
// desde ahora ("¿Actualizo el monto desde ahora?"), en el mismo lote.
export function actualizarMovimiento(uid, original, cambios, { medio = null, montosFijo = null } = {}) {
  const datos = aActualizacion({ ...original, ...cambios }, medio)
  const lote = writeBatch(db)
  lote.update(docRef(uid, 'movimientos', original.id), datos)
  if (montosFijo) {
    lote.update(docRef(uid, 'fijos', montosFijo.id), {
      montos: montosFijo.montos.map((m) => ({ desde: Timestamp.fromDate(m.desde), monto: m.monto })),
    })
  }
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
export function marcarPagado(uid, movimiento, { monto, fecha = new Date(), medio, yaEnSaldo = false }) {
  const final = { ...movimiento, estado: 'pagado', monto, fecha, medioPagoId: medio?.id ?? null, yaEnSaldo }
  const datos = aActualizacion(final, medio) // valida: si algo está mal, el error sale acá mismo
  return updateDoc(docRef(uid, 'movimientos', movimiento.id), datos)
}

// ---------------------------------------------------------------------------
// Compras en cuotas (PR #20)
// ---------------------------------------------------------------------------
// Una compra en cuotas son varios movimientos (uno por cuota) con el mismo
// `compra.id` (ver cuotas.js). Se crean, se editan y se borran juntos, en un
// solo lote: o se guardan todas las cuotas o ninguna.

export const SIN_CONEXION_CUOTAS = 'Necesitás conexión para editar o borrar una compra en cuotas.'

// Las cuotas de una compra, leídas SIEMPRE del servidor. La copia del celular
// tiene solo lo que alguna pantalla ya leyó (casi nunca las cuotas de dentro de
// unos meses): si editáramos o borráramos con esa copia, quedarían cuotas
// sueltas o duplicadas. Sin conexión, falla con un mensaje claro.
export async function movimientosDeCompra(uid, compraId) {
  try {
    const snap = await getDocsFromServer(query(col(uid, 'movimientos'), where('compra.id', '==', compraId)))
    return snap.docs.map(aObjeto)
  } catch (e) {
    if (e?.code === 'unavailable') throw new Error(SIN_CONEXION_CUOTAS)
    throw e
  }
}

// Guarda una compra con tarjeta en `cuotas` cuotas (o en 1, como un movimiento
// común). `datos`: el movimiento con `monto` = TOTAL de la compra y `fecha` =
// la de la compra. `reemplaza`: movimientos que se borran en el mismo lote
// (al editar: las cuotas viejas, o el movimiento común que pasa a ser en cuotas).
// `compraId`: al editar, se conserva el de la compra.
// Devuelve { id, ids, listo }: id de la compra, ids de los movimientos nuevos.
export function guardarCompraEnCuotas(
  uid,
  datos,
  { medio, cuotas, pagadasAntes = 0, reemplaza = [], compraId = null },
) {
  const error = validarCuotas({ cuotas, pagadasAntes })
  if (error) throw new Error(error)
  const movimiento = { concepto: '', categoriaId: null, subcategoriaId: null, fechaVto: null, ...datos }
  delete movimiento.compra
  delete movimiento.yaPagada // en cuotas, lo ya pagado se indica con pagadasAntes

  const id = compraId ?? nuevoId(uid, 'movimientos')
  const documentos =
    cuotas === 1
      ? [aDocumento(movimiento, medio)]
      : armarCuotas({ total: movimiento.monto, cuotas, fecha: movimiento.fecha, pagadasAntes }).map((c) =>
          aDocumento(
            {
              ...movimiento,
              monto: c.monto,
              fecha: c.fecha,
              compra: { id, cuota: c.cuota, cuotas, total: movimiento.monto, fecha: movimiento.fecha, pagadasAntes },
            },
            medio,
          ),
        )

  const lote = writeBatch(db)
  for (const viejo of reemplaza) lote.delete(docRef(uid, 'movimientos', viejo.id))
  const ids = documentos.map((documento) => {
    const nuevo = nuevoId(uid, 'movimientos')
    lote.set(docRef(uid, 'movimientos', nuevo), { ...documento, creadoEn: serverTimestamp() })
    return nuevo
  })
  // Una compra cuenta como un uso de su categoría (no uno por cuota).
  const antes = reemplaza[0]?.categoriaId ?? null
  const despues = movimiento.categoriaId
  if (antes !== despues) {
    if (antes) lote.update(docRef(uid, 'categorias', antes), { usos: increment(-1) })
    if (despues) lote.update(docRef(uid, 'categorias', despues), { usos: increment(1) })
  } else if (!reemplaza.length && despues) {
    lote.update(docRef(uid, 'categorias', despues), { usos: increment(1) })
  }
  if (!reemplaza.length) {
    lote.set(
      docUsuario(uid),
      {
        ultimaCarga: {
          tipo: 'gasto',
          moneda: movimiento.moneda,
          porTipo: { gasto: { categoriaId: movimiento.categoriaId, medioPagoId: movimiento.medioPagoId } },
        },
      },
      { merge: true },
    )
  }
  return { id, ids, listo: lote.commit() }
}

// "Deshacer" justo después de cargar una compra en cuotas: borra las cuotas recién creadas.
export function deshacerCompra(uid, ids, categoriaId = null) {
  const lote = writeBatch(db)
  for (const id of ids) lote.delete(docRef(uid, 'movimientos', id))
  if (categoriaId) lote.update(docRef(uid, 'categorias', categoriaId), { usos: increment(-1) })
  return lote.commit()
}

// Borra todas las cuotas de una compra. Devuelve las cuotas borradas, para "Deshacer".
export async function borrarCompra(uid, compraId) {
  const cuotas = await movimientosDeCompra(uid, compraId)
  const lote = writeBatch(db)
  for (const m of cuotas) lote.delete(docRef(uid, 'movimientos', m.id))
  const categoriaId = cuotas[0]?.categoriaId
  if (categoriaId) lote.update(docRef(uid, 'categorias', categoriaId), { usos: increment(-1) })
  await lote.commit()
  return cuotas
}

// "Deshacer" después de borrar una compra: vuelve a escribir todas sus cuotas.
export function restaurarCompra(uid, cuotas) {
  const lote = writeBatch(db)
  for (const mov of cuotas) {
    const datos = { ...mov }
    delete datos.id
    delete datos.comentario
    for (const clave of ['fecha', 'fechaVto', 'creadoEn']) {
      if (datos[clave] instanceof Date) datos[clave] = Timestamp.fromDate(datos[clave])
    }
    fechasInternas(datos)
    lote.set(docRef(uid, 'movimientos', mov.id), datos)
  }
  const categoriaId = cuotas[0]?.categoriaId
  if (categoriaId) lote.update(docRef(uid, 'categorias', categoriaId), { usos: increment(1) })
  return lote.commit()
}
