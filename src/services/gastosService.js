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
//
// Escrituras "optimistas": las funciones que crean cosas devuelven el id al
// instante y una promesa `listo` que se cumple cuando el servidor confirma.
// Firestore guarda primero en el celular y avisa a las pantallas enseguida,
// así la app no se queda esperando si la señal es mala. Si el servidor
// rechaza la escritura, `listo` falla y la pantalla puede avisar.

import {
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getAggregateFromServer,
  getCountFromServer,
  getDocsFromServer,
  getDoc,
  increment,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  serverTimestamp,
  sum,
  Timestamp,
  updateDoc,
  waitForPendingWrites,
  where,
  writeBatch,
} from 'firebase/firestore'
import { db } from '../firebase/config.js'
import { calcularImpactoSaldo, diferenciaAjuste } from './calculos.js'
import { claveResumen, validarFechasResumen } from './tarjetas.js'
import { esFutura } from './formato.js'
import { buscarPorNombre, NOMBRE_MAX } from './opciones.js'
import { CATEGORIAS_SUGERIDAS, MEDIOS_SUGERIDOS } from './sugeridos.js'

export const TIPOS_MOVIMIENTO = ['gasto', 'ingreso', 'pagoResumen', 'ajuste']
export const MONEDAS = ['ARS', 'USD']
export const ESTADOS = ['pagado', 'pendiente']
export const TIPOS_MEDIO_PAGO = ['efectivo', 'cuenta', 'credito']

// Atajos para no repetir la ruta de cada colección.
const col = (uid, nombre) => collection(db, 'users', uid, nombre)
const docRef = (uid, nombre, id) => doc(db, 'users', uid, nombre, id)
const docUsuario = (uid) => doc(db, 'users', uid)

// Un id nuevo, generado en el celular (no hace falta preguntarle al servidor).
const nuevoId = (uid, coleccion) => doc(col(uid, coleccion)).id

// Convierte un documento de Firestore en un objeto simple: { id, ...datos },
// con las fechas como Date de JavaScript.
function aObjeto(snap) {
  const datos = snap.data()
  for (const clave of ['fecha', 'fechaVto', 'fechaCierre', 'creadoEn']) {
    if (datos[clave] instanceof Timestamp) datos[clave] = datos[clave].toDate()
  }
  return { id: snap.id, ...datos }
}

function validarNombre(nombre) {
  const limpio = nombre.trim().replace(/\s+/g, ' ')
  if (!limpio) throw new Error('Escribí un nombre')
  if (limpio.length > NOMBRE_MAX) throw new Error(`El nombre puede tener hasta ${NOMBRE_MAX} letras`)
  return limpio
}

// ---------------------------------------------------------------------------
// Primera vez: lo mínimo para usar la app; las categorías las elige el usuario
// ---------------------------------------------------------------------------

// Se llama cada vez que se abre la app, pero solo escribe la primera vez
// (queda marcado con `inicializado` en el documento del usuario).
// Crea las categorías protegidas ("Otros" y "Otros ingresos") y "Efectivo", y
// deja marcados los pasos de bienvenida pendientes. La app los muestra en orden
// antes de entrar (ver Layout):
//   eligioCategorias: false → "¿En qué gastás?"
//   eligioMedios: false     → "¿Con qué pagás?"
//   cargoSaldo: false       → "¿Cuánta plata tenés hoy?"
// Las cuentas creadas antes no tienen esos campos (undefined) y no ven las pantallas.
// Un "batch" es un lote de escrituras que se guardan todas juntas o ninguna.
export async function inicializarCuenta(uid) {
  const snap = await getDoc(docUsuario(uid))
  if (snap.exists() && snap.data().inicializado) return

  const lote = writeBatch(db)
  for (const { id, datos } of CATEGORIAS_SUGERIDAS.filter((c) => c.datos.protegida)) {
    lote.set(docRef(uid, 'categorias', id), datos)
  }
  for (const { id, datos } of MEDIOS_SUGERIDOS) lote.set(docRef(uid, 'mediosPago', id), datos)
  lote.set(
    docUsuario(uid),
    { inicializado: true, eligioCategorias: false, eligioMedios: false, cargoSaldo: false },
    { merge: true },
  )
  await lote.commit()
}

// "¿En qué gastás?": crea las sugeridas elegidas (con su id fijo, así no se
// duplican si se repite) y marca que ya eligió.
export function elegirCategoriasIniciales(uid, idsElegidos) {
  const lote = writeBatch(db)
  for (const { id, datos } of CATEGORIAS_SUGERIDAS) {
    if (idsElegidos.has(id)) lote.set(docRef(uid, 'categorias', id), datos)
  }
  lote.set(docUsuario(uid), { eligioCategorias: true }, { merge: true })
  return lote.commit()
}

// "¿Con qué pagás?": crea los medios elegidos (los sugeridos con su id fijo;
// los agregados a mano con uno nuevo) y marca el paso como hecho.
// `plan` sale de planMediosIniciales (opciones.js). Efectivo ya existe: se
// reescribe (por si le cambió el nombre) o se borra si lo desmarcó (en una
// cuenta nueva todavía no tiene movimientos).
export function elegirMediosIniciales(uid, { crear, quitarEfectivo }) {
  const lote = writeBatch(db)
  for (const { id, nombre, tipo } of crear) {
    lote.set(docRef(uid, 'mediosPago', id ?? nuevoId(uid, 'mediosPago')), {
      nombre: validarNombre(nombre),
      tipo,
      archivado: false,
      diaCierre: null,
      diaVencimiento: null,
    })
  }
  if (quitarEfectivo) lote.delete(docRef(uid, 'mediosPago', 'efectivo'))
  lote.set(docUsuario(uid), { eligioMedios: true }, { merge: true })
  return lote.commit()
}

// "Lo hago después" en un paso de la bienvenida: solo lo marca como hecho.
export function saltearPaso(uid, campo) {
  if (!['eligioMedios', 'cargoSaldo'].includes(campo)) throw new Error('Paso desconocido')
  return setDoc(docUsuario(uid), { [campo]: true }, { merge: true })
}

// "Revisar sugeridas": aplica un plan de opciones.js (planSugeridas).
// Lo que se quita se borra si nunca se usó o se archiva si se usó.
// Necesita conexión (para contar los usos en el servidor).
export async function aplicarSugeridas(uid, plan) {
  const lote = writeBatch(db)
  for (const { id, datos } of plan.crear) lote.set(docRef(uid, 'categorias', id), datos)
  for (const c of plan.reactivar) lote.update(docRef(uid, 'categorias', c.id), { archivada: false })
  const usos = await Promise.all(plan.quitar.map((c) => contarUsos(uid, 'categoriaId', c.id)))
  plan.quitar.forEach((c, i) => {
    if (usos[i] > 0) lote.update(docRef(uid, 'categorias', c.id), { archivada: true })
    else lote.delete(docRef(uid, 'categorias', c.id))
  })
  await lote.commit()
  return { archivadas: usos.filter((n) => n > 0).length, borradas: usos.filter((n) => n === 0).length }
}

// ---------------------------------------------------------------------------
// Documento del usuario
// ---------------------------------------------------------------------------

export function escucharUsuario(uid, alCambiar, alFallar) {
  return onSnapshot(docUsuario(uid), (snap) => alCambiar(snap.data() ?? {}), alFallar)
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
  if (m.tipo === 'gasto' && m.estado === 'pagado' && !m.medioPagoId) throw new Error('Elegí con qué pagaste')
  // Lo pagado (o cobrado) ya pasó: hoy o antes. Lo que es a futuro se agenda como pendiente.
  if (m.estado === 'pagado' && esFutura(m.fecha))
    throw new Error('La fecha no puede ser futura. Si es más adelante, agendalo.')
}

// Arma el documento tal como se guarda: fechas como Timestamp e impactoSaldo
// calculado según el tipo del medio de pago.
function aDocumento(movimiento, medio) {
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
// Descargar mis datos
// ---------------------------------------------------------------------------

// Movimientos para el Excel: los del rango, o todos si rango es null.
// Se piden AL SERVIDOR (no a la copia del celular): la copia local puede tener
// solo una parte y el archivo tiene que estar completo. Sin conexión, falla.
export async function obtenerMovimientosParaExportar(uid, rango) {
  const filtros = rango
    ? [where('fecha', '>=', Timestamp.fromDate(rango.desde)), where('fecha', '<', Timestamp.fromDate(rango.hasta))]
    : []
  const snap = await getDocsFromServer(query(col(uid, 'movimientos'), ...filtros, orderBy('fecha')))
  return snap.docs.map(aObjeto)
}

// Recuerda cuándo se descargó la última copia completa (para el recordatorio).
export function marcarCopiaCompleta(uid) {
  return setDoc(docUsuario(uid), { ultimaCopia: serverTimestamp() }, { merge: true })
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

// Cuántos movimientos usan una categoría, subcategoría o medio de pago.
// Lo cuenta el servidor sin descargar los movimientos (1 lectura cada 1000).
// `campo`: 'categoriaId' | 'subcategoriaId' | 'medioPagoId'. Necesita conexión.
export async function contarUsos(uid, campo, id) {
  const snap = await getCountFromServer(query(col(uid, 'movimientos'), where(campo, '==', id)))
  return snap.data().count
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

// ---------------------------------------------------------------------------
// Períodos de las tarjetas
// ---------------------------------------------------------------------------

export function escucharPeriodos(uid, alCambiar, alFallar) {
  return onSnapshot(col(uid, 'periodos'), (snap) => alCambiar(snap.docs.map(aObjeto)), alFallar)
}

// [ref, datos] de un período. `clave`: la del período que se corrige (se
// conserva aunque cambie el mes de vencimiento); null para uno nuevo.
function periodoParaGuardar(uid, medioId, clave, { cierre, vto }) {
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

// Quitar: si nunca se usó se borra; si se usó, se archiva.
export function quitarMedioPago(uid, medio, usos) {
  const ref = docRef(uid, 'mediosPago', medio.id)
  return usos > 0 ? updateDoc(ref, { archivado: true }) : deleteDoc(ref)
}

export function reactivarMedioPago(uid, id) {
  return updateDoc(docRef(uid, 'mediosPago', id), { archivado: false })
}
