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
  deleteDoc,
  doc,
  getDoc,
  getFirestore,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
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

  // Medios de pago de Ana, con id fijo para usarlos en los movimientos.
  await setDoc(doc(db, 'users', ana.uid, 'mediosPago', 'efectivo'), medio('Efectivo', 'efectivo'))
  await setDoc(doc(db, 'users', ana.uid, 'mediosPago', 'visa'), medio('Visa', 'credito', 5, 15))
})

afterAll(async () => {
  await signOut(auth)
  await deleteApp(app)
})

const medio = (nombre, tipo, diaCierre = null, diaVencimiento = null) => ({
  nombre,
  tipo,
  archivado: false,
  diaCierre,
  diaVencimiento,
})

const categoria = (datos = {}) => ({
  nombre: 'Super',
  tipo: 'gasto',
  color: '#5dcaa5',
  icono: null,
  orden: 0,
  archivada: false,
  protegida: false,
  usos: 0,
  subcategorias: [],
  ...datos,
})

// Un gasto de $1500 pagado en efectivo: resta 1500 del saldo.
const movimientoValido = () => ({
  tipo: 'gasto',
  monto: 1500,
  moneda: 'ARS',
  estado: 'pagado',
  fecha: Timestamp.now(),
  fechaVto: null,
  medioPagoId: 'efectivo',
  impactoSaldo: -1500,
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
    await addDoc(collection(db, 'users', ana.uid, 'categorias'), categoria())
    await addDoc(collection(db, 'users', ana.uid, 'mediosPago'), medio('Mercado Pago', 'cuenta'))
  })
})

describe('Carpeta ajena', () => {
  it('Ana NO puede leer el documento de Beto', async () => {
    await esperarDenegado(getDoc(doc(db, 'users', beto.uid)))
  })

  it('Ana NO puede escribir movimientos en la carpeta de Beto', async () => {
    await esperarDenegado(addDoc(collection(db, 'users', beto.uid, 'movimientos'), movimientoValido()))
  })

  it('Ana NO puede leer los fijos de Beto', async () => {
    await esperarDenegado(getDoc(doc(db, 'users', beto.uid, 'fijos', 'luz')))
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
    const ajuste = { tipo: 'ajuste', monto: -10, impactoSaldo: -10, medioPagoId: null }
    await expect(crear({ ...movimientoValido(), ...ajuste })).resolves.toBeDefined()
  })

  it('un ajuste mueve el saldo exactamente en su monto', async () => {
    const ajuste = { tipo: 'ajuste', monto: -3200, impactoSaldo: 0, medioPagoId: null }
    await esperarDenegado(crear({ ...movimientoValido(), ...ajuste }))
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

describe('Fechas', () => {
  const crear = (datos) => addDoc(collection(db, 'users', ana.uid, 'movimientos'), { ...movimientoValido(), ...datos })
  const enDias = (n) => Timestamp.fromMillis(Date.now() + n * 24 * 60 * 60 * 1000)

  it('un movimiento pagado no puede tener fecha futura', async () => {
    await esperarDenegado(crear({ fecha: enDias(3) }))
  })

  it('un pendiente sí puede vencer en el futuro, y no necesita medio de pago', async () => {
    const agendado = {
      estado: 'pendiente',
      fecha: Timestamp.now(),
      fechaVto: enDias(20),
      medioPagoId: null,
      impactoSaldo: 0,
    }
    await expect(crear(agendado)).resolves.toBeDefined()
  })
})

describe('Campos', () => {
  it('ya no se acepta el campo comentario (se usa concepto)', async () => {
    await esperarDenegado(
      addDoc(collection(db, 'users', ana.uid, 'movimientos'), { ...movimientoValido(), comentario: 'x' }),
    )
  })
})

describe('impactoSaldo', () => {
  const crear = (datos) => addDoc(collection(db, 'users', ana.uid, 'movimientos'), { ...movimientoValido(), ...datos })

  it('rechaza un movimiento sin impactoSaldo', async () => {
    const sinImpacto = movimientoValido()
    delete sinImpacto.impactoSaldo
    await esperarDenegado(addDoc(collection(db, 'users', ana.uid, 'movimientos'), sinImpacto))
  })

  it('un gasto con crédito tiene impacto 0, no puede restar', async () => {
    await expect(crear({ medioPagoId: 'visa', impactoSaldo: 0 })).resolves.toBeDefined()
    await esperarDenegado(crear({ medioPagoId: 'visa', impactoSaldo: -1500 }))
  })

  it('un gasto en efectivo tiene que restar su monto', async () => {
    await esperarDenegado(crear({ impactoSaldo: 0 }))
    await esperarDenegado(crear({ impactoSaldo: 999999 }))
  })

  it('un gasto pagado necesita un medio de pago que exista', async () => {
    await esperarDenegado(crear({ medioPagoId: null }))
    await esperarDenegado(crear({ medioPagoId: 'noExiste' }))
  })

  it('un ingreso suma su monto y un pendiente no toca el saldo', async () => {
    await expect(crear({ tipo: 'ingreso', impactoSaldo: 1500 })).resolves.toBeDefined()
    const pendiente = { estado: 'pendiente', fechaVto: Timestamp.now(), impactoSaldo: 0 }
    await expect(crear(pendiente)).resolves.toBeDefined()
    await esperarDenegado(crear({ ...pendiente, impactoSaldo: -1500 }))
  })
})

describe('Categorías y medios de pago', () => {
  const categorias = () => collection(db, 'users', ana.uid, 'categorias')
  const medios = () => collection(db, 'users', ana.uid, 'mediosPago')

  it('rechaza una categoría sin nombre o con campos de más', async () => {
    await esperarDenegado(addDoc(categorias(), categoria({ nombre: '' })))
    await esperarDenegado(addDoc(categorias(), { ...categoria(), extra: 1 }))
  })

  it('no se puede cambiar el tipo de una categoría', async () => {
    const ref = await addDoc(categorias(), categoria())
    await esperarDenegado(updateDoc(ref, { tipo: 'ingreso' }))
  })

  it('la categoría protegida no se puede archivar', async () => {
    const ref = await addDoc(categorias(), categoria({ nombre: 'Otros', protegida: true }))
    await esperarDenegado(updateDoc(ref, { archivada: true }))
    await expect(updateDoc(ref, { nombre: 'Varios' })).resolves.toBeUndefined()
  })

  it('una categoría común y un medio de pago se pueden borrar; "Otros" no', async () => {
    const comun = await addDoc(categorias(), categoria())
    await expect(deleteDoc(comun)).resolves.toBeUndefined()
    const otros = await addDoc(categorias(), categoria({ nombre: 'Otros', protegida: true }))
    await esperarDenegado(deleteDoc(otros))
    const medioNuevo = await addDoc(medios(), medio('Billetera vieja', 'efectivo'))
    await expect(deleteDoc(medioNuevo)).resolves.toBeUndefined()
  })

  it('una tarjeta puede crearse sin fechas, pero si las tiene deben ser válidas', async () => {
    const ref = await addDoc(medios(), medio('Master', 'credito'))
    await expect(updateDoc(ref, { diaCierre: 3, diaVencimiento: 12 })).resolves.toBeUndefined()
    await esperarDenegado(addDoc(medios(), medio('Master', 'credito', 0, 40)))
    await esperarDenegado(addDoc(medios(), medio('Master', 'credito', 2.5, 10)))
  })

  it('el efectivo y la cuenta no llevan días de cierre', async () => {
    await esperarDenegado(addDoc(medios(), medio('Banco', 'cuenta', 5, 15)))
  })

  it('no se puede cambiar el tipo de un medio de pago', async () => {
    await esperarDenegado(
      updateDoc(doc(db, 'users', ana.uid, 'mediosPago', 'efectivo'), {
        tipo: 'credito',
        diaCierre: 1,
        diaVencimiento: 10,
      }),
    )
    await expect(
      updateDoc(doc(db, 'users', ana.uid, 'mediosPago', 'efectivo'), { nombre: 'Billetera' }),
    ).resolves.toBeUndefined()
  })
})

describe('Períodos de tarjetas', () => {
  const fecha = (a, m, d) => Timestamp.fromDate(new Date(a, m - 1, d, 12))
  const periodo = (medioPagoId, datos = {}) => ({
    medioPagoId,
    fechaCierre: fecha(2026, 12, 25),
    fechaVto: fecha(2027, 1, 5),
    ...datos,
  })
  const ref = (id) => doc(db, 'users', ana.uid, 'periodos', id)

  beforeAll(async () => {
    await setDoc(doc(db, 'users', ana.uid, 'mediosPago', 'visa'), medio('Visa', 'credito'))
    await setDoc(doc(db, 'users', ana.uid, 'mediosPago', 'billetera'), medio('Billetera', 'cuenta'))
  })

  it('acepta las fechas de un resumen de una tarjeta de crédito', async () => {
    await setDoc(ref('visa-2027-01'), periodo('visa'))
    await updateDoc(ref('visa-2027-01'), { fechaCierre: fecha(2026, 12, 23) }) // corregirlo también
  })

  it('rechaza un período de un medio que no es tarjeta de crédito', async () => {
    await esperarDenegado(setDoc(ref('billetera-2027-01'), periodo('billetera')))
  })

  it('rechaza un id que no corresponde a la tarjeta', async () => {
    await esperarDenegado(setDoc(ref('otra-2027-01'), periodo('visa')))
  })

  it('rechaza un vencimiento antes del cierre o a más de un mes', async () => {
    await esperarDenegado(setDoc(ref('visa-2027-02'), periodo('visa', { fechaVto: fecha(2026, 12, 20) })))
    await esperarDenegado(setDoc(ref('visa-2027-02'), periodo('visa', { fechaVto: fecha(2027, 2, 5) })))
  })

  it('rechaza campos de más', async () => {
    await esperarDenegado(setDoc(ref('visa-2027-02'), { ...periodo('visa'), total: 100 }))
  })

  it('Ana NO puede leer ni escribir los períodos de Beto', async () => {
    const deBeto = doc(db, 'users', beto.uid, 'periodos', 'visa-2027-01')
    await esperarDenegado(getDoc(deBeto))
    await esperarDenegado(setDoc(deBeto, periodo('visa')))
  })
})

describe('Pago de resumen', () => {
  const crear = (datos) => addDoc(collection(db, 'users', ana.uid, 'movimientos'), datos)
  const pago = (datos = {}) => ({
    tipo: 'pagoResumen',
    monto: 14800,
    moneda: 'ARS',
    fecha: Timestamp.now(),
    concepto: 'Resumen Visa',
    categoriaId: null,
    subcategoriaId: null,
    medioPagoId: 'billetera-pago',
    estado: 'pagado',
    fechaVto: null,
    impactoSaldo: -14800,
    periodoId: 'visa-2027-01',
    cubreMoneda: 'USD',
    cubreMonto: 9.99,
    ...datos,
  })

  beforeAll(async () => {
    await setDoc(doc(db, 'users', ana.uid, 'mediosPago', 'billetera-pago'), medio('Billetera', 'cuenta'))
    await setDoc(doc(db, 'users', ana.uid, 'mediosPago', 'visa-pago'), medio('Visa', 'credito'))
  })

  it('acepta un pago con pesos que cancela la parte en dólares', async () => {
    await expect(crear(pago())).resolves.toBeDefined()
  })

  it('rechaza un pago sin resumen o sin lo que cancela', async () => {
    await esperarDenegado(crear(pago({ periodoId: null })))
    await esperarDenegado(crear(pago({ cubreMonto: 0 })))
    await esperarDenegado(crear(pago({ cubreMoneda: 'EUR' })))
  })

  it('rechaza pagar una tarjeta con otra tarjeta', async () => {
    await esperarDenegado(crear(pago({ medioPagoId: 'visa-pago' })))
  })

  it('rechaza que un pago no baje el saldo', async () => {
    await esperarDenegado(crear(pago({ impactoSaldo: 0 })))
  })

  it('yaEnSaldo: algo pagado antes de cargar el saldo no lo mueve', async () => {
    const base = movimientoValido()
    await expect(crear({ ...base, yaEnSaldo: true, impactoSaldo: 0 })).resolves.toBeDefined()
    await esperarDenegado(crear({ ...base, yaEnSaldo: true })) // no puede restar igual
    await esperarDenegado(crear({ ...base, yaEnSaldo: false, impactoSaldo: 0 })) // sin el aviso, tiene que restar
    await esperarDenegado(
      crear({
        ...base,
        estado: 'pendiente',
        fechaVto: Timestamp.now(),
        medioPagoId: null,
        yaEnSaldo: true,
        impactoSaldo: 0,
      }),
    )
    await expect(crear(pago({ yaEnSaldo: true, impactoSaldo: 0 }))).resolves.toBeDefined()
  })

  it('yaPagada solo en un gasto pagado (y tiene que ser sí o no)', async () => {
    await expect(crear({ ...movimientoValido(), yaPagada: true })).resolves.toBeDefined()
    await esperarDenegado(crear({ ...movimientoValido(), yaPagada: 'si' }))
    await esperarDenegado(crear(pago({ yaPagada: true })))
  })

  it('un gasto no puede llevar periodoId', async () => {
    await esperarDenegado(crear({ ...movimientoValido(), periodoId: 'visa-2027-01' }))
  })

  it('"Ya estaba pagado" se guarda en el período', async () => {
    await setDoc(doc(db, 'users', ana.uid, 'mediosPago', 'visa'), medio('Visa', 'credito'))
    await setDoc(doc(db, 'users', ana.uid, 'periodos', 'visa-2026-12'), {
      medioPagoId: 'visa',
      fechaCierre: Timestamp.fromDate(new Date(2026, 10, 25, 12)),
      fechaVto: Timestamp.fromDate(new Date(2026, 11, 5, 12)),
      pagadoAntes: true,
    })
    await esperarDenegado(updateDoc(doc(db, 'users', ana.uid, 'periodos', 'visa-2026-12'), { pagadoAntes: 'si' }))
  })
})

describe('Confirmar el resumen y descuentos (PR #18)', () => {
  const crear = (datos) => addDoc(collection(db, 'users', ana.uid, 'movimientos'), datos)
  const descuento = (datos = {}) => ({
    tipo: 'descuento',
    monto: 3000,
    moneda: 'ARS',
    estado: 'pagado',
    fecha: Timestamp.now(),
    fechaVto: null,
    concepto: 'Promo supermercado',
    categoriaId: null,
    medioPagoId: 'visa',
    impactoSaldo: 0,
    ...datos,
  })
  // Función (no constante): `ana` recién existe cuando corre el beforeAll de arriba.
  const periodoRef = () => doc(db, 'users', ana.uid, 'periodos', 'visa-2027-02')
  const periodo = (datos = {}) => ({
    medioPagoId: 'visa',
    fechaCierre: Timestamp.fromDate(new Date(2027, 0, 25, 12)),
    fechaVto: Timestamp.fromDate(new Date(2027, 1, 5, 12)),
    ...datos,
  })

  beforeAll(async () => {
    await setDoc(doc(db, 'users', ana.uid, 'mediosPago', 'visa'), medio('Visa', 'credito'))
  })

  it('acepta un descuento en la tarjeta, sin tocar el saldo', async () => {
    await expect(crear(descuento())).resolves.toBeDefined()
    await expect(crear(descuento({ categoriaId: 'g-super' }))).resolves.toBeDefined()
  })

  it('rechaza un descuento que mueve el saldo, pendiente o fuera de una tarjeta', async () => {
    await esperarDenegado(crear(descuento({ impactoSaldo: 3000 })))
    await esperarDenegado(crear(descuento({ estado: 'pendiente', fechaVto: Timestamp.now() })))
    await esperarDenegado(crear(descuento({ medioPagoId: 'efectivo' })))
  })

  it('guarda en el período el total del banco y el saldo anterior', async () => {
    await setDoc(
      periodoRef(),
      periodo({
        totalBanco: { ARS: 52300, USD: 9.99 },
        saldoAnterior: { ARS: 20000, USD: 0 },
        confirmadoEn: Timestamp.now(),
      }),
    )
  })

  it('rechaza montos negativos, de otra moneda o que no son números', async () => {
    await esperarDenegado(setDoc(periodoRef(), periodo({ totalBanco: { ARS: -1, USD: 0 } })))
    await esperarDenegado(setDoc(periodoRef(), periodo({ totalBanco: { ARS: 1, USD: 0, EUR: 5 } })))
    await esperarDenegado(setDoc(periodoRef(), periodo({ saldoAnterior: { ARS: 'mucho', USD: 0 } })))
    await esperarDenegado(setDoc(periodoRef(), periodo({ confirmadoEn: 'ayer' })))
  })
})

describe('Compras en cuotas (PR #20)', () => {
  const ref = () => doc(collection(db, 'users', ana.uid, 'movimientos'))
  const hace = (dias) => Timestamp.fromDate(new Date(Date.now() - dias * 86400000))
  const dentroDe = (meses) => Timestamp.fromDate(new Date(Date.now() + meses * 30 * 86400000))
  const cuota = (k, datos = {}, compra = {}) => ({
    tipo: 'gasto',
    monto: 25000,
    moneda: 'ARS',
    estado: 'pagado',
    fecha: k === 1 ? hace(2) : dentroDe(k - 1),
    fechaVto: null,
    concepto: 'Heladera',
    categoriaId: 'g-casa',
    medioPagoId: 'visa',
    impactoSaldo: 0,
    compra: { id: 'heladera', cuota: k, cuotas: 12, total: 300000, fecha: hace(2), pagadasAntes: 0, ...compra },
    ...datos,
  })

  beforeAll(async () => {
    await setDoc(doc(db, 'users', ana.uid, 'mediosPago', 'visa'), medio('Visa', 'credito'))
  })

  it('acepta las 12 cuotas en un solo lote, con fechas de los meses que vienen', async () => {
    const lote = writeBatch(db)
    for (let k = 1; k <= 12; k++) lote.set(ref(), cuota(k))
    await expect(lote.commit()).resolves.toBeUndefined()
  })

  // El máximo son 60 cuotas, y editar una compra borra las viejas y crea las
  // nuevas en el mismo lote. Las reglas tienen un límite de lecturas (getAfter)
  // por lote: este test confirma que el caso más grande entra.
  it('acepta 60 cuotas en un lote, y reemplazarlas todas en otro', async () => {
    const de60 = (k) =>
      cuota(k, { fecha: k === 1 ? hace(2) : dentroDe(k - 1) }, { id: 'auto', cuotas: 60, total: 1500000 })
    const crear = writeBatch(db)
    const refs = []
    for (let k = 1; k <= 60; k++) {
      const r = ref()
      refs.push(r)
      crear.set(r, de60(k))
    }
    await expect(crear.commit()).resolves.toBeUndefined()
    const editar = writeBatch(db)
    for (const r of refs) editar.delete(r)
    for (let k = 1; k <= 60; k++) editar.set(ref(), de60(k))
    await expect(editar.commit()).resolves.toBeUndefined()
  })

  it('acepta solo las que faltan, si ya había cuotas pagadas', async () => {
    await expect(setDoc(ref(), cuota(5, {}, { pagadasAntes: 4 }))).resolves.toBeUndefined()
    await esperarDenegado(setDoc(ref(), cuota(3, {}, { pagadasAntes: 4 })))
  })

  it('rechaza cuotas con efectivo, una compra futura o datos que no cierran', async () => {
    await esperarDenegado(setDoc(ref(), cuota(2, { medioPagoId: 'efectivo', impactoSaldo: -25000 })))
    await esperarDenegado(setDoc(ref(), cuota(2, {}, { fecha: dentroDe(1) })))
    await esperarDenegado(setDoc(ref(), cuota(2, {}, { cuotas: 1 })))
    await esperarDenegado(setDoc(ref(), cuota(13)))
    await esperarDenegado(setDoc(ref(), cuota(2, {}, { cuotas: 61 })))
    await esperarDenegado(setDoc(ref(), cuota(2, { estado: 'pendiente', fechaVto: dentroDe(1) })))
  })

  it('un gasto común con fecha futura sigue rechazado', async () => {
    const comun = cuota(2)
    delete comun.compra
    await esperarDenegado(setDoc(ref(), comun))
  })
})

describe('Gastos e ingresos fijos', () => {
  const fijoRef = (id = 'luz') => doc(db, 'users', ana.uid, 'fijos', id)
  const ficha = (datos = {}) => ({
    tipo: 'gasto',
    concepto: 'Luz',
    categoriaId: 'g-servicios',
    subcategoriaId: null,
    moneda: 'ARS',
    aproximado: true,
    frecuencia: 'mensual',
    desde: Timestamp.fromDate(new Date(2027, 0, 10)),
    hasta: null,
    montos: [{ desde: Timestamp.fromDate(new Date(2027, 0, 10)), monto: 45000 }],
    omitidos: [],
    creadoEn: Timestamp.now(),
    ...datos,
  })
  const pagoDeFijo = (datos = {}) => ({
    ...movimientoValido(),
    fijo: { id: 'luz', fecha: Timestamp.fromDate(new Date(2027, 0, 10)) },
    ...datos,
  })

  it('acepta una ficha válida, y omitir, terminar o cambiar el monto', async () => {
    await expect(setDoc(fijoRef(), ficha())).resolves.toBeUndefined()
    await expect(updateDoc(fijoRef(), { omitidos: ['2027-02-10'] })).resolves.toBeUndefined()
    await expect(updateDoc(fijoRef(), { hasta: Timestamp.fromDate(new Date(2027, 5, 10)) })).resolves.toBeUndefined()
    await expect(updateDoc(fijoRef(), { montos: [...ficha().montos, ficha().montos[0]] })).resolves.toBeUndefined()
  })

  it('rechaza fichas con datos que no cierran', async () => {
    await esperarDenegado(setDoc(fijoRef('x'), ficha({ frecuencia: 'quincenal' })))
    await esperarDenegado(setDoc(fijoRef('x'), ficha({ tipo: 'ajuste' })))
    await esperarDenegado(setDoc(fijoRef('x'), ficha({ montos: [] })))
    await esperarDenegado(setDoc(fijoRef('x'), ficha({ aproximado: 'sí' })))
    await esperarDenegado(setDoc(fijoRef('x'), ficha({ hasta: Timestamp.fromDate(new Date(2026, 0, 1)) })))
    await esperarDenegado(setDoc(fijoRef('x'), ficha({ otroCampo: 'visa' })))
    await esperarDenegado(setDoc(fijoRef('x'), ficha({ concepto: 'x'.repeat(81) })))
  })

  it('con tarjeta: solo gastos y solo con una tarjeta de crédito', async () => {
    await expect(setDoc(fijoRef('netflix'), ficha({ medioPagoId: 'visa' }))).resolves.toBeUndefined()
    await esperarDenegado(setDoc(fijoRef('x'), ficha({ medioPagoId: 'efectivo' })))
    await esperarDenegado(setDoc(fijoRef('x'), ficha({ medioPagoId: 'no-existe' })))
    await esperarDenegado(setDoc(fijoRef('x'), ficha({ tipo: 'ingreso', medioPagoId: 'visa' })))
  })

  it('quitar una tarjeta con fijos: en un solo lote, sin que queden apuntando a ella', async () => {
    const amex = doc(db, 'users', ana.uid, 'mediosPago', 'amex')
    const medio = { nombre: 'Amex', tipo: 'credito', archivado: false, diaCierre: null, diaVencimiento: null }
    await setDoc(amex, medio)
    await setDoc(fijoRef('spotify'), ficha({ medioPagoId: 'amex' }))
    const lote = writeBatch(db)
    lote.delete(amex)
    lote.update(fijoRef('spotify'), { medioPagoId: null })
    await expect(lote.commit()).resolves.toBeUndefined()

    await setDoc(amex, medio)
    await setDoc(fijoRef('gimnasio'), ficha({ medioPagoId: 'amex' }))
    const terminar = writeBatch(db)
    terminar.delete(amex)
    terminar.update(fijoRef('gimnasio'), { hasta: Timestamp.fromDate(new Date(2027, 5, 9)), medioPagoId: null })
    await expect(terminar.commit()).resolves.toBeUndefined()
  })

  it('el cargo automático: una compra con la tarjeta, con id fijo y que cubre un vencimiento', async () => {
    const cargo = doc(db, 'users', ana.uid, 'movimientos', 'fijo-netflix-2027-01-10')
    const datos = pagoDeFijo({
      medioPagoId: 'visa',
      impactoSaldo: 0,
      fijo: { id: 'netflix', fecha: Timestamp.fromDate(new Date(2027, 0, 10)) },
    })
    await expect(setDoc(cargo, datos)).resolves.toBeUndefined()
    await expect(
      setDoc(doc(db, 'users', ana.uid, 'movimientos', 'fijo-netflix-2026-10-10'), { ...datos, yaPagada: true }),
    ).resolves.toBeUndefined()
  })

  it('pausar, reanudar y cambiar el calendario (Ajustes)', async () => {
    const dia = (m, d) => Timestamp.fromDate(new Date(2027, m, d, 12))
    await setDoc(fijoRef('gas'), ficha())
    await expect(updateDoc(fijoRef('gas'), { pausadoDesde: dia(1, 1) })).resolves.toBeUndefined()
    await expect(updateDoc(fijoRef('gas'), { pausadoDesde: null, omitidos: ['2027-02-10'] })).resolves.toBeUndefined()
    await expect(
      updateDoc(fijoRef('gas'), { desde: dia(3, 20), frecuencia: 'bimestral', omitidos: [], concepto: 'Gas' }),
    ).resolves.toBeUndefined()
    await esperarDenegado(updateDoc(fijoRef('gas'), { pausadoDesde: 'mañana' }))
  })

  it('un gasto fijo no se convierte en ingreso', async () => {
    await setDoc(fijoRef('alquiler'), ficha())
    await esperarDenegado(updateDoc(fijoRef('alquiler'), { tipo: 'ingreso' }))
  })

  it('el pago de un fijo dice qué vencimiento cubre', async () => {
    const movs = collection(db, 'users', ana.uid, 'movimientos')
    await expect(addDoc(movs, pagoDeFijo())).resolves.toBeDefined()
    await expect(
      addDoc(movs, pagoDeFijo({ tipo: 'ingreso', impactoSaldo: 1500, medioPagoId: 'efectivo' })),
    ).resolves.toBeDefined()
    await esperarDenegado(addDoc(movs, pagoDeFijo({ fijo: { id: 'luz' } })))
    await esperarDenegado(addDoc(movs, pagoDeFijo({ fijo: { id: 'luz', fecha: 'el 10' } })))
    await esperarDenegado(addDoc(movs, pagoDeFijo({ fijo: { id: 'luz', fecha: Timestamp.now(), extra: 1 } })))
    await esperarDenegado(addDoc(movs, pagoDeFijo({ tipo: 'ajuste', impactoSaldo: 1500, medioPagoId: null })))
  })
})

describe('Documento del usuario (PR #15)', () => {
  const usuario = () => doc(db, 'users', ana.uid)

  it('acepta lo que guarda la app: bienvenida, última carga y última copia', async () => {
    await setDoc(usuario(), { inicializado: true, eligioCategorias: false, cargoSaldo: true }, { merge: true })
    await setDoc(
      usuario(),
      { ultimaCarga: { tipo: 'gasto', moneda: 'ARS', porTipo: { gasto: { categoriaId: 'x', medioPagoId: 'y' } } } },
      { merge: true },
    )
    await setDoc(usuario(), { ultimaCopia: Timestamp.now() }, { merge: true })
    await setDoc(usuario(), { primerosPasos: true, pasosListos: ['fijos'] }, { merge: true })
    await setDoc(usuario(), { saldoDesde: { ARS: Timestamp.now() } }, { merge: true })
  })

  it('acepta la última carga en el formato viejo (cuentas creadas antes)', async () => {
    await setDoc(
      usuario(),
      { ultimaCarga: { tipo: 'gasto', categoriaId: 'x', medioPagoId: 'y', moneda: 'ARS' } },
      { merge: true },
    )
  })

  it('rechaza campos que no son del modelo o con el tipo equivocado', async () => {
    await esperarDenegado(setDoc(usuario(), { basura: 'x'.repeat(1000) }, { merge: true }))
    await esperarDenegado(setDoc(usuario(), { inicializado: 'si' }, { merge: true }))
    await esperarDenegado(setDoc(usuario(), { primerosPasos: 'si' }, { merge: true }))
    await esperarDenegado(setDoc(usuario(), { pasosListos: 'fijos' }, { merge: true }))
    await esperarDenegado(setDoc(usuario(), { saldoDesde: { ARS: 'hoy' } }, { merge: true }))
    await esperarDenegado(setDoc(usuario(), { nombre: 'x'.repeat(41) }, { merge: true }))
    await esperarDenegado(setDoc(usuario(), { ultimaCarga: { porTipo: { ahorro: {} } } }, { merge: true }))
  })
})

describe('Textos con largo máximo (PR #15)', () => {
  const crear = (datos) => addDoc(collection(db, 'users', ana.uid, 'movimientos'), datos)

  it('acepta un concepto de hasta 80 letras', async () => {
    await expect(crear({ ...movimientoValido(), concepto: 'x'.repeat(80) })).resolves.toBeDefined()
  })

  it('rechaza un concepto larguísimo o que no es texto', async () => {
    await esperarDenegado(crear({ ...movimientoValido(), concepto: 'x'.repeat(81) }))
    await esperarDenegado(crear({ ...movimientoValido(), concepto: 123 }))
    await esperarDenegado(crear({ ...movimientoValido(), categoriaId: 'x'.repeat(65) }))
  })
})

describe('Carpetas que la app no usa', () => {
  it('"resumenes" quedó cerrada hasta que se construya la conciliación', async () => {
    await esperarDenegado(setDoc(doc(db, 'users', ana.uid, 'resumenes', 'r1'), { total: 1 }))
    await esperarDenegado(getDoc(doc(db, 'users', ana.uid, 'resumenes', 'r1')))
  })
})

describe('Eliminar la cuenta', () => {
  const de = (persona, ...ruta) => doc(db, 'users', persona.uid, ...ruta)

  it('nadie puede borrar la cuenta ni los datos de otro', async () => {
    await esperarDenegado(deleteDoc(de(beto)))
    await esperarDenegado(deleteDoc(de(beto, 'categorias', 'g-otros')))
  })

  it('"Otros" se puede borrar solo junto con el documento del usuario', async () => {
    await setDoc(de(ana), { inicializado: true }, { merge: true })
    await setDoc(de(ana, 'categorias', 'g-otros'), categoria({ nombre: 'Otros', protegida: true }))
    await esperarDenegado(deleteDoc(de(ana, 'categorias', 'g-otros')))
    const lote = writeBatch(db)
    lote.delete(de(ana, 'categorias', 'g-otros'))
    lote.delete(de(ana))
    await expect(lote.commit()).resolves.toBeUndefined()
    expect((await getDoc(de(ana))).exists()).toBe(false)
  })
})

describe('Sin sesión', () => {
  it('nadie sin login puede leer nada', async () => {
    await signOut(auth)
    await esperarDenegado(getDoc(doc(db, 'users', ana.uid)))
  })
})
