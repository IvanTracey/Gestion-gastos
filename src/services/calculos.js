// Cálculos del resumen. Son "funciones puras": reciben datos y devuelven un
// resultado, sin leer ni guardar nada. Así se pueden probar fácil y no
// dependen de Firebase.

import { inicioDeMes, parsearMonto, sumarMeses } from './formato.js'

// ¿Cuánto suma o resta este movimiento al saldo? Es el valor que se guarda en
// cada movimiento como `impactoSaldo`, así el servidor puede sumar el saldo
// sin descargar los movimientos (ver decisiones del proyecto).
// En los gastos depende del TIPO del medio de pago, nunca del nombre.
export function calcularImpactoSaldo(mov, medio) {
  if (mov.estado !== 'pagado') return 0 // un pendiente todavía no movió plata
  if (mov.yaEnSaldo) return 0 // es de antes de cargar el saldo, que ya lo tenía en cuenta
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

// ¿Este pago (o cobro) es de ANTES del día en que el usuario cargó su saldo?
// Entonces ese saldo ya lo tenía descontado, y restarlo de nuevo daría mal: el
// formulario pregunta (ver PreguntaSaldo.jsx). Devuelve la fecha del saldo, o
// null si no hay nada que preguntar. `saldoDesde`: { ARS, USD } del documento del
// usuario (Timestamp). Con tarjeta no aplica: no toca el saldo.
export function anteriorAlSaldo(saldoDesde, moneda, fecha, medio) {
  const carga = saldoDesde?.[moneda]?.toDate?.() ?? null
  if (!carga || !fecha || medio?.tipo === 'credito') return null
  return diasHasta(fecha, carga) < 0 ? carga : null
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

// Cuánto cuenta un movimiento como gasto: la compra suma y el descuento de la
// tarjeta (PR #18) resta. Lo demás (ingresos, pagos de resumen, ajustes) no es gasto.
export function montoComoGasto(mov) {
  if (mov.estado !== 'pagado') return 0
  if (mov.tipo === 'gasto') return mov.monto
  if (mov.tipo === 'descuento') return -mov.monto
  return 0
}

// Id del renglón de los descuentos sin categoría.
export const ID_DESCUENTOS = 'descuentos'

// Total gastado por categoría. Acá SÍ entran las compras con crédito:
// la tarjeta es solo el medio de pago. Los pagos de resumen y los ajustes no
// son gastos, así que no suman. Los pendientes tampoco: todavía no se gastaron
// (se ven aparte, en "Pendiente"). Un descuento resta de su categoría; sin
// categoría, va a "descuentos" (en negativo).
export function totalPorCategoria(movimientos, moneda) {
  const totales = {}
  for (const mov of movimientos) {
    const monto = montoComoGasto(mov)
    if (!monto || mov.moneda !== moneda) continue
    const clave = mov.categoriaId ?? (mov.tipo === 'descuento' ? ID_DESCUENTOS : 'sinCategoria')
    totales[clave] = Math.round(((totales[clave] ?? 0) + monto) * 100) / 100
  }
  return totales
}

// Suma de lo que falta pagar (gastos pendientes y pagos de resumen pendientes).
// Los ingresos pendientes no cuentan acá: son plata por cobrar, no deudas.
// Incluye los resúmenes de tarjeta (items con `esResumen` y `montos` por moneda).
export function totalAPagar(movimientos, moneda) {
  return movimientos.reduce((suma, m) => {
    if (m.esResumen) return suma + (m.montos[moneda] ?? 0)
    if (m.estado === 'pendiente' && m.moneda === moneda && m.tipo !== 'ingreso') return suma + m.monto
    return suma
  }, 0)
}

// Suma de lo que falta cobrar (ingresos agendados).
export function totalACobrar(movimientos, moneda) {
  return movimientos
    .filter((m) => m.estado === 'pendiente' && m.moneda === moneda && m.tipo === 'ingreso')
    .reduce((suma, m) => suma + m.monto, 0)
}

// ---------------------------------------------------------------------------
// Lo agendado, por mes
// ---------------------------------------------------------------------------
// Lo agendado se ordena según el mes en que vence, respecto de hoy:
//   vencido     → la fecha ya pasó (en cobros: "atrasado"). Vence hoy no es vencido.
//   actual      → vence en lo que queda de este mes.
//   siguiente   → vence el mes que viene.
//   masAdelante → después (cuotas lejanas, servicios que ya conocés…).
export const GRUPOS_VENCIMIENTO = ['vencido', 'actual', 'siguiente', 'masAdelante']

export function grupoDeVencimiento(fechaVto, hoy = new Date()) {
  const dia = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())
  if (fechaVto < dia) return 'vencido'
  if (fechaVto < sumarMeses(inicioDeMes(hoy), 1)) return 'actual'
  if (fechaVto < sumarMeses(inicioDeMes(hoy), 2)) return 'siguiente'
  return 'masAdelante'
}

// Cuántos días faltan para `fecha` (negativo si ya pasó). Se redondea: el día
// que cambia la hora tiene 23 o 25 horas.
export function diasHasta(fecha, hoy = new Date()) {
  const dia = (f) => new Date(f.getFullYear(), f.getMonth(), f.getDate())
  return Math.round((dia(fecha) - dia(hoy)) / 86400000)
}

// "Vence pronto" (Inicio): los pagos vencidos y los que vencen de acá a 7 días
// (hoy incluido), del más viejo al más nuevo. Los cobros no van.
export const DIAS_VENCE_PRONTO = 7
export function vencenPronto(items, hoy = new Date()) {
  return items
    .filter((m) => m.tipo !== 'ingreso' && diasHasta(m.fechaVto, hoy) <= DIAS_VENCE_PRONTO)
    .sort((a, b) => a.fechaVto - b.fechaVto)
}

// Totales de lo agendado en una moneda, separados por mes (con los resúmenes de tarjeta):
// { aPagar: { vencido, actual, siguiente, masAdelante }, aCobrar: { ...igual } }
export function pendientesPorMes(movimientos, moneda, hoy = new Date()) {
  const vacio = () => Object.fromEntries(GRUPOS_VENCIMIENTO.map((g) => [g, 0]))
  const totales = { aPagar: vacio(), aCobrar: vacio() }
  for (const m of movimientos) {
    // Resumen de tarjeta: un pago más, en el mes en que vence.
    if (m.esResumen) {
      totales.aPagar[grupoDeVencimiento(m.fechaVto, hoy)] += m.montos[moneda] ?? 0
      continue
    }
    if (m.estado !== 'pendiente' || m.moneda !== moneda) continue
    const lado = m.tipo === 'ingreso' ? totales.aCobrar : totales.aPagar
    lado[grupoDeVencimiento(m.fechaVto, hoy)] += m.monto
  }
  return totales
}

// "Te queda libre" = disponible − lo vencido − lo que vence este mes.
// Lo del mes que viene no resta todavía (se ve en "A pagar"), y los cobros
// futuros no suman: el libre se arma solo con plata que ya tenés.
export function calcularLibre(saldo, aPagar) {
  return saldo - aPagar.vencido - aPagar.actual
}

// Proyección de la Agenda: con cuánto llegás a fin del mes que viene si
// pagás y cobrás todo lo agendado hasta entonces (vencido incluido).
export function proyeccionMesSiguiente(saldo, { aPagar, aCobrar }) {
  const pagos = aPagar.vencido + aPagar.actual + aPagar.siguiente
  const cobros = aCobrar.vencido + aCobrar.actual + aCobrar.siguiente
  return { pagos, cobros, resultado: saldo - pagos + cobros }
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
    } else if (mov.tipo === 'gasto' || mov.tipo === 'descuento') t.gastos += montoComoGasto(mov)
    else if (mov.tipo === 'ingreso') t.ingresos += mov.monto
  }
  return totales
}

// Compras con tarjeta de crédito ya hechas: todavía no bajaron el saldo
// (lo hace el pago del resumen), pero esa plata ya está comprometida.
export function totalComprasCredito(movimientos, mediosPago, moneda) {
  const esCredito = new Set(mediosPago.filter((m) => m.tipo === 'credito').map((m) => m.id))
  return movimientos
    .filter((m) => m.moneda === moneda && esCredito.has(m.medioPagoId))
    .reduce((suma, m) => suma + montoComoGasto(m), 0)
}

// Filtros de la lista de movimientos. Cada filtro vacío (null) no filtra.
// tipo: 'gasto' | 'ingreso' | 'agendado' (lo pendiente de pagar o cobrar).
export const TIPOS_FILTRO = ['gasto', 'ingreso', 'agendado']

export function filtrarMovimientos(movimientos, { tipo = null, categoriaId = null, medioPagoId = null } = {}) {
  return movimientos.filter(
    (m) =>
      // El filtro "Gastos" incluye los descuentos de la tarjeta (restan gasto).
      (!tipo ||
        (tipo === 'agendado'
          ? m.estado === 'pendiente'
          : m.tipo === tipo || (tipo === 'gasto' && m.tipo === 'descuento'))) &&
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
