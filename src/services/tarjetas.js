// Períodos de las tarjetas de crédito. Funciones puras (sin Firebase).
//
// Un PERÍODO va de un cierre al siguiente: las compras hechas hasta el día de
// cierre (inclusive) entran en el resumen que cierra ese día y se paga en su
// fecha de vencimiento.
//
// De dónde salen las fechas:
//   - Períodos GUARDADOS: los que el usuario cargó o corrigió (colección
//     `periodos`). Su id es `${medioId}-${AAAA-MM del vencimiento}`: un resumen
//     por mes de vencimiento, así no se duplican.
//   - Períodos CALCULADOS: entre uno guardado y otro, y antes o después, se
//     repiten las fechas mes a mes (mismo día; si no existe, el último del mes).
//   - Tarjetas viejas, con día de cierre y de vencimiento pero sin períodos
//     guardados: se arman a partir de esos días.

const DIA = 86400000

// Medianoche del mismo día (para comparar fechas sin la hora).
export const soloDia = (f) => new Date(f.getFullYear(), f.getMonth(), f.getDate())

// Fin del día: una compra del día de cierre todavía entra en ese resumen.
const finDelDia = (f) => new Date(f.getFullYear(), f.getMonth(), f.getDate(), 23, 59, 59, 999)

// El mismo día, `n` meses después (o antes). Si ese día no existe en el mes
// (31 de febrero), el último día del mes.
export function mismoDiaMeses(fecha, n) {
  const anio = fecha.getFullYear()
  const mes = fecha.getMonth() + n
  const ultimo = new Date(anio, mes + 1, 0).getDate()
  return new Date(anio, mes, Math.min(fecha.getDate(), ultimo))
}

// Clave de un resumen: una por tarjeta y por mes de vencimiento.
export function claveResumen(medioId, fechaVto) {
  return `${medioId}-${fechaVto.getFullYear()}-${String(fechaVto.getMonth() + 1).padStart(2, '0')}`
}

// Próximo período de una tarjeta vieja, a partir de sus días de cierre y de
// vencimiento. Null si no los tiene.
export function periodoDesdeDias(medio, hoy = new Date()) {
  if (medio.diaCierre == null || medio.diaVencimiento == null) return null
  const base = soloDia(hoy)
  const enMes = (anio, mes, dia) => new Date(anio, mes, Math.min(dia, new Date(anio, mes + 1, 0).getDate()))
  let cierre = enMes(base.getFullYear(), base.getMonth(), medio.diaCierre)
  if (cierre < base) cierre = enMes(base.getFullYear(), base.getMonth() + 1, medio.diaCierre)
  // Si el día de vencimiento es mayor que el de cierre, vence el mismo mes; si no, el siguiente.
  const mesVto = medio.diaVencimiento > medio.diaCierre ? cierre.getMonth() : cierre.getMonth() + 1
  const vto = enMes(cierre.getFullYear(), mesVto, medio.diaVencimiento)
  return { cierre, vto }
}

// ¿A esta tarjeta le faltan las fechas? (No tiene períodos guardados ni días.)
export function faltanFechasTarjeta(medio, periodos) {
  if (medio.tipo !== 'credito') return false
  if (periodos.some((p) => p.medioPagoId === medio.id)) return false
  return medio.diaCierre == null || medio.diaVencimiento == null
}

// Lista de períodos de una tarjeta que cubre de `desde` a `hasta` (por fecha
// de cierre), ordenada. Cada uno: { clave, medioPagoId, inicio, cierre, vto, guardado }.
// `inicio` es el cierre anterior (las compras de ese día ya no entran).
export function periodosDeTarjeta(medio, guardados, { desde, hasta }, hoy = new Date()) {
  const propios = guardados
    .filter((p) => p.medioPagoId === medio.id)
    .map((p) => ({
      clave: p.id,
      cierre: soloDia(p.fechaCierre),
      vto: soloDia(p.fechaVto),
      guardado: true,
      pagadoAntes: Boolean(p.pagadoAntes),
    }))
    .sort((a, b) => a.cierre - b.cierre)

  let anclas = propios
  if (anclas.length === 0) {
    const semilla = periodoDesdeDias(medio, hoy)
    if (!semilla) return []
    anclas = [{ clave: claveResumen(medio.id, semilla.vto), ...semilla, guardado: false }]
  }

  const repetido = (ancla, k) => {
    const cierre = mismoDiaMeses(ancla.cierre, k)
    const vto = mismoDiaMeses(ancla.vto, k)
    return { clave: claveResumen(medio.id, vto), cierre, vto, guardado: false }
  }

  const lista = []
  // Antes de la primera ancla: hacia atrás hasta cubrir `desde`.
  const atras = []
  for (let k = -1; ; k--) {
    const p = repetido(anclas[0], k)
    atras.unshift(p)
    if (p.cierre < desde || k < -60) break
  }
  lista.push(...atras)

  anclas.forEach((ancla, i) => {
    lista.push(ancla)
    const siguiente = anclas[i + 1]
    for (let k = 1; k < 60; k++) {
      const p = repetido(ancla, k)
      // Entre dos guardadas: hasta un poco antes de la siguiente (puede haber corrido la fecha).
      if (siguiente && p.cierre >= new Date(siguiente.cierre - 10 * DIA)) break
      lista.push(p)
      if (!siguiente && p.cierre >= hasta) break
    }
  })

  // Sin claves repetidas: una guardada gana a una calculada del mismo mes de vencimiento.
  const porClave = new Map()
  for (const p of lista) {
    if (!porClave.has(p.clave) || p.guardado) porClave.set(p.clave, p)
  }
  const sinDuplicar = [...porClave.values()].sort((a, b) => a.cierre - b.cierre)
  return sinDuplicar.map((p, i) => ({ ...p, medioPagoId: medio.id, inicio: i > 0 ? sinDuplicar[i - 1].cierre : null }))
}

// ¿En qué período entra una compra? En el primero cuyo cierre (fin del día)
// es igual o posterior a la fecha de compra.
export function periodoDeCompra(periodos, fecha) {
  return periodos.find((p) => fecha <= finDelDia(p.cierre)) ?? null
}

// Compras con tarjeta de crédito de un medio (gastos pagados con ese medio).
const esCompraDe = (medioId) => (m) => m.tipo === 'gasto' && m.estado === 'pagado' && m.medioPagoId === medioId

// Total y compras de cada período: { [clave]: { ARS, USD, compras } }
export function comprasPorPeriodo(periodos, movimientos, medioId) {
  const totales = Object.fromEntries(
    periodos.map((p) => [p.clave, { ARS: 0, USD: 0, compras: [], yaPagado: { ARS: 0, USD: 0 } }]),
  )
  for (const m of movimientos.filter(esCompraDe(medioId))) {
    const p = periodoDeCompra(periodos, m.fecha)
    // Antes del inicio del período (si se pasó un solo período, por ejemplo): no es de este resumen.
    if (!p || (p.inicio && m.fecha <= finDelDia(p.inicio))) continue
    const t = totales[p.clave]
    t[m.moneda] = Math.round((t[m.moneda] + m.monto) * 100) / 100
    // Compras cargadas en un resumen que ya venció y se dio por pagado (ver resumenVencidoDeCompra).
    if (m.yaPagada) t.yaPagado[m.moneda] = Math.round((t.yaPagado[m.moneda] + m.monto) * 100) / 100
    t.compras.push(m)
  }
  for (const t of Object.values(totales)) t.compras.sort((a, b) => b.fecha - a.fecha)
  return totales
}

// Lo que muestra la card de una tarjeta en la Agenda:
//   sinFechas → hay que cargar las fechas del resumen.
//   cerrado   → el último resumen que ya cerró y todavía no venció (a pagar).
//   actual    → el período en curso (cierra hoy o después).
// Cada uno con { periodo, ARS, USD, compras }.
export function estadoTarjeta(medio, guardados, movimientos, hoy = new Date()) {
  if (faltanFechasTarjeta(medio, guardados)) return { sinFechas: true }
  const base = soloDia(hoy)
  const periodos = periodosDeTarjeta(
    medio,
    guardados,
    {
      desde: mismoDiaMeses(base, -3),
      hasta: mismoDiaMeses(base, 2),
    },
    hoy,
  )
  const totales = comprasPorPeriodo(periodos, movimientos, medio.id)
  const iActual = periodos.findIndex((p) => p.cierre >= base)
  const conTotal = (p) => (p ? { periodo: p, ...totales[p.clave] } : null)
  const actual = conTotal(periodos[iActual])
  const anterior = iActual > 0 ? periodos[iActual - 1] : null
  const cerrado = anterior && anterior.vto >= base ? conTotal(anterior) : null
  return { sinFechas: false, actual, cerrado, periodos }
}

// Validación de fechas cargadas a mano. Devuelve un texto de error o null.
export function validarFechasResumen(cierre, vto) {
  if (!cierre || !vto) return 'Completá las dos fechas.'
  if (vto <= cierre) return 'El vencimiento tiene que ser después del cierre.'
  if ((vto - cierre) / DIA > 31) return 'Entre el cierre y el vencimiento no puede haber más de un mes.'
  return null
}

// ---------------------------------------------------------------------------
// El resumen como pago (PR #14)
// ---------------------------------------------------------------------------
// El resumen NO se guarda: se calcula a partir de las compras del período,
// menos lo que ya se pagó. Cada "Pago de resumen" (movimiento tipo
// pagoResumen) indica qué resumen paga (`periodoId`) y qué parte cancela:
// `cubreMoneda` y `cubreMonto`. Ejemplo: la parte en dólares pagada con
// pesos es un movimiento en ARS que cubre US$ 9,99.
// Si se borra un pago, el resumen vuelve a aparecer solo.

const redondear = (n) => Math.round(n * 100) / 100

// Lo cubierto por los pagos de cada resumen: { [periodoId]: { ARS, USD } }
export function cubiertoPorResumen(movimientos) {
  const cubierto = {}
  for (const m of movimientos) {
    if (m.tipo !== 'pagoResumen' || !m.periodoId) continue
    const c = (cubierto[m.periodoId] ??= { ARS: 0, USD: 0 })
    c[m.cubreMoneda] = redondear(c[m.cubreMoneda] + m.cubreMonto)
  }
  return cubierto
}

// Resúmenes a pagar de todas las tarjetas, listos para "A pagar":
//   { id, esResumen, tipo: 'resumen', estado: 'pendiente', medio, periodo,
//     fechaVto, abierto, montos: { ARS, USD } (lo que falta), total, cubierto }
// Entran los que ya cerraron y el período en curso (abierto: todavía suma
// compras). No entran los marcados "Ya estaba pagado" ni los ya cubiertos.
export function resumenesPendientes(tarjetas, guardados, movimientos, hoy = new Date()) {
  const base = soloDia(hoy)
  const cubierto = cubiertoPorResumen(movimientos)
  const items = []
  for (const medio of tarjetas) {
    if (faltanFechasTarjeta(medio, guardados)) continue
    const periodos = periodosDeTarjeta(
      medio,
      guardados,
      { desde: mismoDiaMeses(base, -4), hasta: mismoDiaMeses(base, 1) },
      hoy,
    )
    const totales = comprasPorPeriodo(periodos, movimientos, medio.id)
    const iActual = periodos.findIndex((p) => p.cierre >= base)
    periodos.forEach((periodo, i) => {
      if (iActual >= 0 && i > iActual) return // períodos futuros: todavía no tienen compras
      if (periodo.pagadoAntes) return
      const total = { ARS: totales[periodo.clave].ARS, USD: totales[periodo.clave].USD }
      const pagado = cubierto[periodo.clave] ?? { ARS: 0, USD: 0 }
      const yaPagado = totales[periodo.clave].yaPagado
      const montos = {
        ARS: Math.max(0, redondear(total.ARS - pagado.ARS - yaPagado.ARS)),
        USD: Math.max(0, redondear(total.USD - pagado.USD - yaPagado.USD)),
      }
      if (montos.ARS === 0 && montos.USD === 0) return
      items.push({
        id: `resumen-${periodo.clave}`,
        esResumen: true,
        tipo: 'resumen',
        estado: 'pendiente',
        medio,
        periodo,
        fechaVto: periodo.vto,
        abierto: i === iActual,
        vencido: periodo.vto < base,
        montos,
        total,
        cubierto: pagado,
      })
    })
  }
  return items.sort((a, b) => a.fechaVto - b.fechaVto)
}

// Diferencia entre lo pagado y lo que falta del resumen, en una parte.
// > 0: pagaste de más (falta cargar algo, impuestos o cargos).
// < 0: pagaste de menos (pago parcial, un gasto de más o un descuento).
export function diferenciaPago(pagado, pendiente) {
  return redondear(pagado - pendiente)
}

// Cuánto cancela un pago de una parte, según qué pasó con la diferencia:
//   'parcial'    → cancela solo lo pagado (el resto sigue pendiente).
//   'descuento'  → cancela todo lo pendiente (pagaste menos por un descuento).
//   'gasto'      → pagaste de más: se carga un gasto por la diferencia, así
//                  que se cancela lo pagado (el pendiente pasa a ser igual).
//   sin diferencia → cancela todo lo pendiente.
export function montoCubierto(pagado, pendiente, motivo) {
  const dif = diferenciaPago(pagado, pendiente)
  if (dif === 0) return pendiente
  if (dif < 0) return motivo === 'parcial' ? pagado : pendiente
  return pagado
}

// Al cargar una compra con tarjeta: si su fecha cae en un resumen que ya
// venció, devuelve ese período (para darla por pagada de entrada: lo normal es
// que ese resumen ya se haya pagado). Si no, null.
export function resumenVencidoDeCompra(medio, guardados, fecha, hoy = new Date()) {
  if (!medio || medio.tipo !== 'credito' || !fecha) return null
  const periodos = periodosDeTarjeta(
    medio,
    guardados,
    { desde: mismoDiaMeses(soloDia(fecha), -1), hasta: mismoDiaMeses(soloDia(fecha), 1) },
    hoy,
  )
  const periodo = periodoDeCompra(periodos, fecha)
  return periodo && periodo.vto < soloDia(hoy) ? periodo : null
}

// Resúmenes anteriores de una tarjeta (los que ya vencieron), del más reciente
// al más antiguo, para "Ver resúmenes anteriores". `movimientos` tiene que
// cubrir desde `desde` (compras y pagos). Solo los que tienen compras y que
// empiezan dentro del rango (si no, el total quedaría incompleto). Cada uno:
//   { periodo, total: { ARS, USD }, falta: { ARS, USD }, estado, compras }
//   estado: 'pagado' | 'pendiente' | 'antes' ("Ya estaba pagado")
export function historialTarjeta(medio, guardados, movimientos, desde, hoy = new Date()) {
  const base = soloDia(hoy)
  const periodos = periodosDeTarjeta(medio, guardados, { desde, hasta: base }, hoy)
  const totales = comprasPorPeriodo(periodos, movimientos, medio.id)
  const cubierto = cubiertoPorResumen(movimientos)
  return periodos
    .filter((p) => p.vto < base && p.inicio && p.inicio >= soloDia(desde))
    .map((periodo) => {
      const t = totales[periodo.clave]
      const pagado = cubierto[periodo.clave] ?? { ARS: 0, USD: 0 }
      const falta = {
        ARS: Math.max(0, redondear(t.ARS - pagado.ARS - t.yaPagado.ARS)),
        USD: Math.max(0, redondear(t.USD - pagado.USD - t.yaPagado.USD)),
      }
      const estado = periodo.pagadoAntes ? 'antes' : falta.ARS === 0 && falta.USD === 0 ? 'pagado' : 'pendiente'
      return { periodo, total: { ARS: t.ARS, USD: t.USD }, falta, estado, compras: t.compras }
    })
    .filter((r) => r.total.ARS > 0 || r.total.USD > 0)
    .reverse()
}
