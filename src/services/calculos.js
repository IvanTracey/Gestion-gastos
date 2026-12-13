// Cálculos del resumen. Son "funciones puras": reciben datos y devuelven un
// resultado, sin leer ni guardar nada. Así se pueden probar fácil y no
// dependen de Firebase.

import { parsearMonto } from './formato.js'

// ¿Cuánto suma o resta este movimiento al saldo? Es el valor que se guarda en
// cada movimiento como `impactoSaldo`, así el servidor puede sumar el saldo
// sin descargar los movimientos (ver decisiones del proyecto).
// En los gastos depende del TIPO del medio de pago, nunca del nombre.
export function calcularImpactoSaldo(mov, medio) {
  if (mov.estado !== 'pagado') return 0 // un pendiente todavía no movió plata
  switch (mov.tipo) {
    case 'ingreso':
    case 'ajuste':
      return mov.monto
    case 'pagoResumen':
      return -mov.monto
    case 'gasto':
      // Una compra con crédito no saca plata hoy: la saca el pago del resumen.
      return medio?.tipo === 'credito' ? 0 : -mov.monto
    default:
      return 0
  }
}

// Saldo = ingresos + ajustes − gastos pagados (efectivo o cuenta) − pagos de resumen.
// Se calcula por moneda: nunca se mezclan pesos con dólares.
export function calcularSaldo(movimientos, mediosPago, moneda) {
  const mediosPorId = Object.fromEntries(mediosPago.map((m) => [m.id, m]))
  return movimientos
    .filter((mov) => mov.moneda === moneda)
    .reduce((saldo, mov) => saldo + calcularImpactoSaldo(mov, mediosPorId[mov.medioPagoId]), 0)
}

// Lo mismo que hace Firestore en el servidor con sum('impactoSaldo'):
// suma lo que cada movimiento ya tiene guardado.
export function sumarImpactos(movimientos, moneda) {
  return movimientos.filter((m) => m.moneda === moneda).reduce((suma, m) => suma + (m.impactoSaldo ?? 0), 0)
}

// Total gastado por categoría. Acá SÍ entran las compras con crédito:
// la tarjeta es solo el medio de pago. Los pagos de resumen y los ajustes no
// son gastos, así que no suman. Los pendientes tampoco: todavía no se gastaron
// (se ven aparte, en "Pendiente").
export function totalPorCategoria(movimientos, moneda) {
  const totales = {}
  for (const mov of movimientos) {
    if (mov.tipo !== 'gasto' || mov.moneda !== moneda || mov.estado !== 'pagado') continue
    const clave = mov.categoriaId ?? 'sinCategoria'
    totales[clave] = (totales[clave] ?? 0) + mov.monto
  }
  return totales
}

// Suma de lo que falta pagar (gastos pendientes y pagos de resumen pendientes).
// Los ingresos pendientes no cuentan acá: son plata por cobrar, no deudas.
export function totalAPagar(movimientos, moneda) {
  return movimientos
    .filter((m) => m.estado === 'pendiente' && m.moneda === moneda && m.tipo !== 'ingreso')
    .reduce((suma, m) => suma + m.monto, 0)
}

// Suma de lo que falta cobrar (ingresos agendados).
export function totalACobrar(movimientos, moneda) {
  return movimientos
    .filter((m) => m.estado === 'pendiente' && m.moneda === moneda && m.tipo === 'ingreso')
    .reduce((suma, m) => suma + m.monto, 0)
}

// "Te queda libre" = saldo − pendientes.
export function calcularLibre(saldo, pendiente) {
  return saldo - pendiente
}

// Agrupa los movimientos por día, respetando el orden en que llegan
// (de la consulta ya vienen del más nuevo al más viejo).
// → [{ clave: '2026-12-10', fecha, movimientos: [...] }, ...]
export function agruparPorDia(movimientos) {
  const grupos = []
  for (const mov of movimientos) {
    const f = mov.fecha
    const clave = `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`
    const ultimo = grupos.at(-1)
    if (ultimo?.clave === clave) ultimo.movimientos.push(mov)
    else grupos.push({ clave, fecha: f, movimientos: [mov] })
  }
  return grupos
}

// Totales de una lista de movimientos, por moneda: gastos pagados (incluye
// compras con crédito), ingresos cobrados, lo que falta pagar y lo que falta cobrar.
// Los ajustes y los pagos de resumen no cuentan: no son gastos ni ingresos.
export function totalesPorMoneda(movimientos) {
  const vacio = () => ({ gastos: 0, ingresos: 0, aPagar: 0, aCobrar: 0 })
  const totales = { ARS: vacio(), USD: vacio() }
  for (const mov of movimientos) {
    const t = totales[mov.moneda]
    if (!t) continue
    if (mov.estado === 'pendiente') {
      if (mov.tipo === 'ingreso') t.aCobrar += mov.monto
      else t.aPagar += mov.monto
    } else if (mov.tipo === 'gasto') t.gastos += mov.monto
    else if (mov.tipo === 'ingreso') t.ingresos += mov.monto
  }
  return totales
}

// Compras con tarjeta de crédito ya hechas: todavía no bajaron el saldo
// (lo hace el pago del resumen), pero esa plata ya está comprometida.
export function totalComprasCredito(movimientos, mediosPago, moneda) {
  const esCredito = new Set(mediosPago.filter((m) => m.tipo === 'credito').map((m) => m.id))
  return movimientos
    .filter((m) => m.tipo === 'gasto' && m.estado === 'pagado' && m.moneda === moneda && esCredito.has(m.medioPagoId))
    .reduce((suma, m) => suma + m.monto, 0)
}

// Filtros de la lista de movimientos. Cada filtro vacío (null) no filtra.
// tipo: 'gasto' | 'ingreso' | 'agendado' (lo pendiente de pagar o cobrar).
export const TIPOS_FILTRO = ['gasto', 'ingreso', 'agendado']

export function filtrarMovimientos(movimientos, { tipo = null, categoriaId = null, medioPagoId = null } = {}) {
  return movimientos.filter(
    (m) =>
      (!tipo || (tipo === 'agendado' ? m.estado === 'pendiente' : m.tipo === tipo)) &&
      (!categoriaId || m.categoriaId === categoriaId) &&
      (!medioPagoId || m.medioPagoId === medioPagoId),
  )
}

// ---------------------------------------------------------------------------
// Ajuste de saldo
// ---------------------------------------------------------------------------

// "Sumar por partes": suma los montos escritos (formato argentino).
// Los vacíos o inválidos no cuentan. Devuelve null si no hay ninguno válido.
export function sumarPartes(textos) {
  const validos = textos.map((t) => (t === '' ? NaN : parsearMonto(t))).filter((n) => !Number.isNaN(n))
  if (validos.length === 0) return null
  return Math.round(validos.reduce((a, b) => a + b, 0) * 100) / 100
}

// Diferencia entre lo que el usuario tiene de verdad y lo que dice la app.
// Redondeada a centavos para que 0,1 + 0,2 no deje "basura".
export function diferenciaAjuste(real, actual) {
  return Math.round((real - actual) * 100) / 100
}
