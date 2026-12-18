// Compras en cuotas con tarjeta de crédito (PR #20). Funciones puras (sin Firebase).
//
// Cómo se guarda una compra en cuotas: UN MOVIMIENTO POR CUOTA, todos con el
// mismo `compra.id`. La cuota 1 lleva la fecha de la compra, la 2 la del mes
// siguiente, y así. Por eso cada cuota cae sola en su resumen y todo lo que ya
// existía (resúmenes, confirmación, Agenda, gasto por categoría) funciona sin
// cambios: el gasto de cada mes es la cuota de ese mes.
//
// Cada movimiento lleva `compra`: { id, cuota, cuotas, total, fecha, pagadasAntes }
//   - cuota / cuotas: "3 de 12".
//   - total: lo que se paga en total (con intereses, si tiene). Cada cuota = total / cuotas.
//   - fecha: la fecha de la compra (la de la cuota 1).
//   - pagadasAntes: cuotas que ya estaban pagadas al cargarla (por ejemplo, al
//     empezar a usar la app). Esas no se crean.

import { comprasPorPeriodo, mismoDiaMeses, periodosDeTarjeta, resumenVencidoDeCompra, soloDia } from './tarjetas.js'

// Las más usadas, para elegir de un toque (2: Mercado Pago a veces las da sin interés).
export const OPCIONES_CUOTAS = [1, 2, 3, 6, 12]
export const MAXIMO_CUOTAS = 60

const redondear = (n) => Math.round(n * 100) / 100

// El valor de cada cuota, con centavos. La última se ajusta para que la suma
// dé justo el total (100 en 3 cuotas: 33,33 · 33,33 · 33,34).
export function valoresDeCuotas(total, cuotas) {
  const base = Math.floor((total / cuotas) * 100) / 100
  const valores = Array(cuotas).fill(base)
  valores[cuotas - 1] = redondear(total - base * (cuotas - 1))
  return valores
}

// Las cuotas a crear: [{ cuota, monto, fecha }], salteando las ya pagadas.
// La cuota k lleva el mismo día que la compra, k − 1 meses después (y la hora
// de la compra, así no cambia de lugar dentro del día).
export function armarCuotas({ total, cuotas, fecha, pagadasAntes = 0 }) {
  const valores = valoresDeCuotas(total, cuotas)
  const lista = []
  for (let k = pagadasAntes + 1; k <= cuotas; k++) {
    const dia = mismoDiaMeses(fecha, k - 1)
    dia.setHours(fecha.getHours(), fecha.getMinutes(), fecha.getSeconds(), fecha.getMilliseconds())
    lista.push({ cuota: k, monto: valores[k - 1], fecha: dia })
  }
  return lista
}

// Cuántas cuotas de una compra caen en resúmenes que ya vencieron: lo más
// probable es que ya estén pagadas. Sirve para sugerir "¿Cuántas cuotas ya
// pagaste?" (el usuario lo puede cambiar).
export function cuotasVencidas(medio, guardados, { cuotas, fecha }, hoy = new Date()) {
  return armarCuotas({ total: cuotas, cuotas, fecha }).filter((c) =>
    resumenVencidoDeCompra(medio, guardados, c.fecha, hoy),
  ).length
}

// "cuota 3/12" (null si no es una cuota).
export const textoCuota = (mov) => (mov.compra ? `cuota ${mov.compra.cuota}/${mov.compra.cuotas}` : null)

// Revisa lo que eligió el usuario antes de armar las cuotas.
export function validarCuotas({ cuotas, pagadasAntes = 0 }) {
  if (!Number.isInteger(cuotas) || cuotas < 1) return 'Elegí en cuántas cuotas.'
  if (cuotas > MAXIMO_CUOTAS) return `Hasta ${MAXIMO_CUOTAS} cuotas.`
  if (!Number.isInteger(pagadasAntes) || pagadasAntes < 0) return 'Revisá cuántas cuotas ya pagaste.'
  if (pagadasAntes >= cuotas) return 'Si ya pagaste todas las cuotas, no hace falta cargarla.'
  return null
}

// "Cuotas que vienen" de una tarjeta: lo que ya está comprometido en los
// próximos resúmenes (los que todavía no cerraron, después del actual), y las
// compras en cuotas que siguen. `movimientos`: los que tienen fecha después de
// hoy (las cuotas futuras). Devuelve:
//   resumenes: [{ periodo, total: { ARS, USD } }] con algo, del más cercano al más lejano.
//   compras:   [{ id, concepto, categoriaId, moneda, cuotas, total, quedan, monto }]
//              (quedan: cuotas de los próximos resúmenes; monto: lo que suman).
export function cuotasQueVienen(medio, guardados, movimientos, hoy = new Date(), meses = 24) {
  const base = soloDia(hoy)
  const hasta = mismoDiaMeses(base, meses)
  const periodos = periodosDeTarjeta(medio, guardados, { desde: base, hasta }, hoy)
  // El primero que cierra hoy o después es el actual: ese ya se ve en "Período actual".
  const futuros = periodos.filter((p) => p.cierre >= base).slice(1)
  // Con TODOS los períodos: una cuota que cae en el actual tiene que ir al
  // actual (si solo se pasaran los futuros, caería en el primero de ellos).
  const totales = comprasPorPeriodo(periodos, movimientos, medio.id)

  const resumenes = []
  const porCompra = new Map()
  for (const periodo of futuros) {
    const t = totales[periodo.clave]
    const cuotas = t.compras.filter((m) => m.compra)
    if (cuotas.length === 0) continue
    resumenes.push({ periodo, total: { ARS: t.ARS, USD: t.USD } })
    for (const m of cuotas) {
      const c = porCompra.get(m.compra.id) ?? {
        id: m.compra.id,
        concepto: m.concepto,
        categoriaId: m.categoriaId,
        moneda: m.moneda,
        cuotas: m.compra.cuotas,
        total: m.compra.total,
        quedan: 0,
        monto: 0,
      }
      c.quedan += 1
      c.monto = redondear(c.monto + m.monto)
      porCompra.set(m.compra.id, c)
    }
  }
  // Primero las que terminan más tarde (las que más pesan).
  const compras = [...porCompra.values()].sort((a, b) => b.quedan - a.quedan)
  return { resumenes, compras }
}
