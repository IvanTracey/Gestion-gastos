// Tests de las reglas de seguridad de Firestore (firestore.rules).
// Corren contra los emuladores locales, nunca contra la base real:
//   npm run test:reglas
// Requiere Java instalado (el emulador de Firestore corre sobre Java).
//
// Cada test crea usuarios reales en el emulador de Auth y prueba qué puede
// leer o escribir cada uno.

import { deleteApp, initializeApp } from 'firebase/app'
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
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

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
    await expect(getDoc(doc(db, 'users', beto.uid))).rejects.toThrow(/permission/i)
  })

  it('Ana NO puede escribir movimientos en la carpeta de Beto', async () => {
    await expect(addDoc(collection(db, 'users', beto.uid, 'movimientos'), movimientoValido())).rejects.toThrow(
      /permission/i,
    )
  })

  it('Ana NO puede crear colecciones que no existen en el modelo', async () => {
    await expect(addDoc(collection(db, 'users', ana.uid, 'cualquierCosa'), { x: 1 })).rejects.toThrow(/permission/i)
  })
})

describe('Validación de movimientos', () => {
  const crear = (datos) => addDoc(collection(db, 'users', ana.uid, 'movimientos'), datos)

  it('rechaza un tipo inválido', async () => {
    await expect(crear({ ...movimientoValido(), tipo: 'regalo' })).rejects.toThrow(/permission/i)
  })

  it('rechaza una moneda inválida', async () => {
    await expect(crear({ ...movimientoValido(), moneda: 'EUR' })).rejects.toThrow(/permission/i)
  })

  it('rechaza un gasto con monto negativo', async () => {
    await expect(crear({ ...movimientoValido(), monto: -10 })).rejects.toThrow(/permission/i)
  })

  it('acepta un ajuste negativo', async () => {
    await expect(crear({ ...movimientoValido(), tipo: 'ajuste', monto: -10 })).resolves.toBeDefined()
  })

  it('rechaza un pendiente sin fecha de vencimiento', async () => {
    await expect(crear({ ...movimientoValido(), estado: 'pendiente' })).rejects.toThrow(/permission/i)
  })

  it('rechaza campos que no están en el modelo', async () => {
    await expect(crear({ ...movimientoValido(), hackeo: 'x'.repeat(1000) })).rejects.toThrow(/permission/i)
  })

  it('rechaza una edición que deja el movimiento inválido', async () => {
    const ref = await crear(movimientoValido())
    await expect(updateDoc(ref, { moneda: 'EUR' })).rejects.toThrow(/permission/i)
  })
})

describe('Sin sesión', () => {
  it('nadie sin login puede leer nada', async () => {
    await signOut(auth)
    await expect(getDoc(doc(db, 'users', ana.uid))).rejects.toThrow(/permission/i)
  })
})
