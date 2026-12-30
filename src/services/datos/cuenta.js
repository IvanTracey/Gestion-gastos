// Cuenta del usuario: primera vez (bienvenida), documento del usuario
// y la descarga de los datos (Excel).
// Es parte de la capa de datos: ver gastosService.js.

import {
  arrayUnion,
  getDocsFromServer,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  serverTimestamp,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore'
import { db } from '../../firebase/config.js'
import { CATEGORIAS_SUGERIDAS, MEDIOS_SUGERIDOS } from '../sugeridos.js'
import { col, docRef, docUsuario, nuevoId, aObjeto, validarNombre } from './base.js'
import { contarUsos } from './categorias.js'

// ---------------------------------------------------------------------------
// Eliminar la cuenta: todos los datos del usuario
// ---------------------------------------------------------------------------

// Un lote de Firestore admite hasta 500 escrituras.
const POR_LOTE = 400

// Borrar un documento NO borra sus subcolecciones: hay que recorrer cada una.
// El orden importa: primero los fijos, porque si se borraran antes sus cargos,
// la app los volvería a registrar (ver useRegistrarCargos). Las categorías
// protegidas y el documento del usuario van al final, juntos en un lote (las
// reglas solo dejan borrar "Otros" si la cuenta deja de existir).
// Lee del SERVIDOR y se puede repetir: si se corta la conexión a mitad de
// camino, volver a llamarla sigue desde donde quedó.
export async function borrarTodosLosDatos(uid) {
  for (const nombre of ['fijos', 'movimientos', 'periodos', 'mediosPago', 'categorias']) {
    const { docs } = await getDocsFromServer(col(uid, nombre))
    const borrables = docs.filter((d) => !d.data().protegida)
    for (let i = 0; i < borrables.length; i += POR_LOTE) {
      const lote = writeBatch(db)
      for (const d of borrables.slice(i, i + POR_LOTE)) lote.delete(docRef(uid, nombre, d.id))
      await lote.commit()
    }
  }
  const { docs: protegidas } = await getDocsFromServer(col(uid, 'categorias'))
  const ultimo = writeBatch(db)
  for (const d of protegidas) ultimo.delete(docRef(uid, 'categorias', d.id))
  ultimo.delete(docUsuario(uid))
  await ultimo.commit()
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
// `cargoSaldo: false` no es una pantalla: el saldo se carga al final, cuando ya
// está lo demás (Inicio y "Poné la app al día" lo invitan). Hasta entonces no se
// muestra un disponible, porque sería un número inventado.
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
    { inicializado: true, eligioCategorias: false, eligioMedios: false, cargoSaldo: false, primerosPasos: true },
    { merge: true },
  )
  await lote.commit()
}

// "¿En qué gastás?": crea las categorías elegidas (con su id fijo, así no se
// duplican si se repite) y marca que ya eligió.
// `elegidas` sale de categoriasDeBienvenida (opciones.js).
export function elegirCategoriasIniciales(uid, elegidas) {
  const lote = writeBatch(db)
  for (const { id, datos } of elegidas) {
    lote.set(docRef(uid, 'categorias', id), { ...datos, nombre: validarNombre(datos.nombre) })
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

// "Listo" en un paso de "Poné la app al día".
export function marcarPasoListo(uid, paso) {
  return setDoc(docUsuario(uid), { pasosListos: arrayUnion(paso) }, { merge: true })
}

// La card "Poné la app al día" del Inicio: las cuentas nuevas la tienen prendida;
// se puede ocultar y volver a ver (Ajustes → Cómo usar la app).
export function mostrarPrimerosPasos(uid, mostrar) {
  return setDoc(docUsuario(uid), { primerosPasos: mostrar }, { merge: true })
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
