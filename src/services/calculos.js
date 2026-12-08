// Cálculos del resumen. Son "funciones puras": reciben datos y devuelven un
// resultado, sin leer ni guardar nada. Así se pueden probar fácil y no
// dependen de Firebase.

// ¿Este movimiento cambia el saldo? Depende del TIPO del medio de pago,
// nunca del nombre.
function afectaSaldo(mov, mediosPorId) {
  if (mov.estado !== 'pagado') return false
  if (mov.tipo === 'gasto') {
    const medio = mediosPorId[mov.medioPagoId]
    // Una compra con crédito no saca plata hoy: la saca el pago del resumen.
    return medio?.tipo !== 'credito'
  }
  return true // ingreso, pagoResumen y ajuste siempre afectan
}

// Saldo = ingresos + ajustes − gastos pagados (efectivo o cuenta) − pagos de resumen.
// Se calcula por moneda: nunca se mezclan pesos con dólares.
export function calcularSaldo(movimientos, mediosPago, moneda) {
  const mediosPorId = Object.fromEntries(mediosPago.map((m) => [m.id, m]))
  let saldo = 0
  for (const mov of movimientos) {
    if (mov.moneda !== moneda || !afectaSaldo(mov, mediosPorId)) continue
    if (mov.tipo === 'ingreso' || mov.tipo === 'ajuste') saldo += mov.monto
    else saldo -= mov.monto // gasto o pagoResumen
  }
  return saldo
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
export function totalPendiente(movimientos, moneda) {
  return movimientos
    .filter((m) => m.estado === 'pendiente' && m.moneda === moneda)
    .reduce((suma, m) => suma + m.monto, 0)
}

// "Te queda libre" = saldo − pendientes.
export function calcularLibre(saldo, pendiente) {
  return saldo - pendiente
}
