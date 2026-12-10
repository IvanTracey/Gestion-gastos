// Tests de las reglas de seguridad de Firestore (firestore.rules).
// Corren contra los emuladores locales, nunca contra la base real:
//   npm run test:reglas
// Requiere Java instalado (el emulador de Firestore corre sobre Java).
//
// Cada test crea usuarios reales en el emulador de Auth y prueba qué puede
// leer o escribir cada uno.

import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth, signOut } from 'firebase/auth'
import {
  addDoc,
  collection,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getFirestore,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore'
import { deleteApp, initializeApp, setLogLevel } from 'firebase/app'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

// Las operaciones rechazadas son justamente lo que probamos: silenciamos los
// avisos que Firestore imprime por cada una para que la salida se lea limpia.
setLogLevel('silent')

// Verifica que Firestore rechazó la operación por las reglas.
// Comparamos el CÓDIGO del error, no el texto: el texto cambia según la
// operación (en las lecturas dice "false for 'get' @ L33"), el código no.
async function esperarDenegado(promesa) {
  await expect(promesa).rejects.toMatchObject({ code: 'permission-denied' })
}

const PROYECTO = 'demo-gastos' // los proyectos "demo-" no tocan nada real

let app, auth, db
let ana, beto // dos usuarios para probar que uno no ve lo del otro

beforeAll(async () => {
  app = initializeApp({ apiKey: 'demo', projectId: PROYECTO })
  auth = getAuth(app)
  db = getFirestore(app)
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)

  const sufijo = Date.now()
  beto = (await createUserWithEmailAndPassword(auth, `beto${sufijo}@test.com`, 'secreto123')).user
  ana = (await createUserWithEmailAndPassword(auth, `ana${sufijo}@test.com`, 'secreto123')).user
  // Queda logueada Ana (la última que se registró).
})

afterAll(async () => {
  await signOut(auth)
  await deleteApp(app)
})

const movimientoValido = () => ({
  tipo: 'gasto',
  monto: 1500,
  moneda: 'ARS',
  estado: 'pagado',
  fecha: Timestamp.now(),
  fechaVto: null,
})

describe('Carpeta propia', () => {
  it('Ana puede crear y leer sus movimientos', async () => {
    const ref = await addDoc(collection(db, 'users', ana.uid, 'movimientos'), movimientoValido())
    const snap = await getDoc(ref)
    expect(snap.data().monto).toBe(1500)
  })

  it('Ana puede escribir su documento de usuario', async () => {
    await expect(setDoc(doc(db, 'users', ana.uid), { nombre: 'Ana' })).resolves.toBeUndefined()
  })

  it('Ana puede crear categorías y medios de pago', async () => {
    await addDoc(collection(db, 'users', ana.uid, 'categorias'), { nombre: 'Super', tipo: 'gasto' })
    await addDoc(collection(db, 'users', ana.uid, 'mediosPago'), { nombre: 'Visa', tipo: 'credito' })
  })
})

describe('Carpeta ajena', () => {
  it('Ana NO puede leer el documento de Beto', async () => {
    await esperarDenegado(getDoc(doc(db, 'users', beto.uid)))
  })

  it('Ana NO puede escribir movimientos en la carpeta de Beto', async () => {
    await esperarDenegado(addDoc(collection(db, 'users', beto.uid, 'movimientos'), movimientoValido()))
  })

  it('Ana NO puede crear colecciones que no existen en el modelo', async () => {
    await esperarDenegado(addDoc(collection(db, 'users', ana.uid, 'cualquierCosa'), { x: 1 }))
  })
})

describe('Validación de movimientos', () => {
  const crear = (datos) => addDoc(collection(db, 'users', ana.uid, 'movimientos'), datos)

  it('rechaza un tipo inválido', async () => {
    await esperarDenegado(crear({ ...movimientoValido(), tipo: 'regalo' }))
  })

  it('rechaza una moneda inválida', async () => {
    await esperarDenegado(crear({ ...movimientoValido(), moneda: 'EUR' }))
  })

  it('rechaza un gasto con monto negativo', async () => {
    await esperarDenegado(crear({ ...movimientoValido(), monto: -10 }))
  })

  it('acepta un ajuste negativo', async () => {
    await expect(crear({ ...movimientoValido(), tipo: 'ajuste', monto: -10 })).resolves.toBeDefined()
  })

  it('rechaza un pendiente sin fecha de vencimiento', async () => {
    await esperarDenegado(crear({ ...movimientoValido(), estado: 'pendiente' }))
  })

  it('rechaza campos que no están en el modelo', async () => {
    await esperarDenegado(crear({ ...movimientoValido(), hackeo: 'x'.repeat(1000) }))
  })

  it('rechaza una edición que deja el movimiento inválido', async () => {
    const ref = await crear(movimientoValido())
    await esperarDenegado(updateDoc(ref, { moneda: 'EUR' }))
  })
})

describe('Sin sesión', () => {
  it('nadie sin login puede leer nada', async () => {
    await signOut(auth)
    await esperarDenegado(getDoc(doc(db, 'users', ana.uid)))
  })
})
