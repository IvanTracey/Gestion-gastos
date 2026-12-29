// Cómo se muestra un movimiento en pantalla (textos y signo del monto).
// Funciones puras, probadas en presentacion.test.js.
import { diasHasta, ID_DESCUENTOS, totalPorCategoria } from './calculos.js'
import { textoCuota } from './cuotas.js'
import { fechaCorta, formatearMoneda } from './formato.js'

// Textos que describen un movimiento, a partir de sus ids.
// Si la categoría o el medio ya no existen, lo decimos en vez de romper.
export function describir(mov, categoriasPorId, mediosPorId) {
  const categoria = categoriasPorId[mov.categoriaId]
  const subcategoria = categoria?.subcategorias?.find((s) => s.id === mov.subcategoriaId)
  const medio = mediosPorId[mov.medioPagoId]

  const nombreCategoria =
    mov.tipo === 'ajuste'
      ? 'Ajuste de saldo'
      : mov.tipo === 'pagoResumen'
        ? 'Pago de resumen'
        : mov.tipo === 'descuento'
          ? (categoria?.nombre ?? 'Descuento o reintegro')
          : (categoria?.nombre ?? 'Sin categoría')

  return {
    titulo:
      mov.concepto || subcategoria?.nombre || (mov.tipo === 'descuento' ? 'Descuento o reintegro' : nombreCategoria),
    detalle: [
      mov.concepto || subcategoria ? nombreCategoria : null,
      mov.concepto ? subcategoria?.nombre : null,
      medio?.nombre,
      textoCuota(mov), // "cuota 3/12" (PR #20)
      mov.fijo ? 'Fijo' : null, // el pago (o cobro) de un gasto o ingreso fijo
    ]
      .filter(Boolean)
      .join(' · '),
    color: categoria?.color,
    categoria: nombreCategoria,
    subcategoria: subcategoria?.nombre,
    medio,
  }
}

// Cuándo vence, contado en días: "Vence mañana", "Vence en 3 días · 1/1", "! Venció ayer".
export function textoVence(fechaVto, hoy = new Date()) {
  const dias = diasHasta(fechaVto, hoy)
  if (dias < -1) return `! Venció el ${fechaCorta(fechaVto)}`
  if (dias === -1) return '! Venció ayer'
  if (dias === 0) return 'Vence hoy'
  if (dias === 1) return 'Vence mañana'
  return `Vence en ${dias} días · ${fechaCorta(fechaVto)}`
}

// "Vence pronto" plegada: "! 1 vencido · 4 por vencer".
export function cuentaVencimientos(vencidos, porVencer) {
  return [
    vencidos > 0 && `! ${vencidos} ${vencidos === 1 ? 'vencido' : 'vencidos'}`,
    porVencer > 0 && `${porVencer} por vencer`,
  ]
    .filter(Boolean)
    .join(' · ')
}

// El ingreso, el ajuste positivo y el descuento de la tarjeta suman (+); el resto resta (−).
export function esPositivo(mov) {
  return mov.tipo === 'ingreso' || mov.tipo === 'descuento' || (mov.tipo === 'ajuste' && mov.monto > 0)
}

export function montoConSigno(mov) {
  return `${esPositivo(mov) ? '+' : '−'}${formatearMoneda(Math.abs(mov.monto), mov.moneda)}`
}

// Gastos del mes por categoría, de mayor a menor, con nombre, color y
// porcentaje del total. Para la lista "En qué gastaste" del inicio.
// Los descuentos ya restaron de su categoría. Lo que queda en negativo (los
// descuentos sin categoría, o una categoría con más descuento que gasto este
// mes) va al final en un renglón "Descuentos", sin porcentaje ni barra.
export function resumenPorCategoria(movimientos, moneda, categoriasPorId) {
  const totales = totalPorCategoria(movimientos, moneda)
  const positivos = Object.entries(totales).filter(([, monto]) => monto > 0)
  const base = positivos.reduce((a, [, monto]) => a + monto, 0)
  const lista = positivos
    .map(([id, monto]) => ({
      id,
      nombre: categoriasPorId[id]?.nombre ?? 'Sin categoría',
      color: categoriasPorId[id]?.color,
      monto,
      porcentaje: base ? Math.round((monto / base) * 100) : 0,
    }))
    .sort((a, b) => b.monto - a.monto)
  const descuentos = Math.round(Object.values(totales).reduce((a, m) => a + (m < 0 ? m : 0), 0) * 100) / 100
  if (descuentos < 0)
    lista.push({ id: ID_DESCUENTOS, nombre: 'Descuentos y reintegros', monto: descuentos, porcentaje: null })
  return lista
}

// Estado de un movimiento, con las palabras que corresponden a cada tipo:
// un gasto se "paga" y un ingreso se "cobra". Un ajuste o un descuento no tienen estado (null).
// Si ya pasó la fecha y sigue pendiente: "Vencido" (gasto) o "Atrasado" (ingreso).
export function textoEstado(mov, hoy = new Date()) {
  if (mov.tipo === 'ajuste' || mov.tipo === 'descuento') return null
  const esIngreso = mov.tipo === 'ingreso'
  if (mov.estado === 'pagado') return esIngreso ? 'Cobrado' : 'Pagado'
  const paso = mov.fechaVto && mov.fechaVto < inicioDelDia(hoy)
  if (esIngreso) return paso ? 'Atrasado' : 'Por cobrar'
  return paso ? 'Vencido' : 'Pendiente'
}

function inicioDelDia(fecha) {
  return new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate())
}

// Qué significa la fecha de un movimiento pagado, según qué es y con qué se pagó:
// - ingreso → el día que entró la plata
// - crédito → el día de la compra, que decide en qué resumen entra
// - efectivo o cuenta → el día que salió la plata
export function textosFecha(tipo, medio) {
  if (tipo === 'ingreso') return { titulo: 'Fecha de cobro' }
  if (medio?.tipo === 'credito')
    return {
      titulo: 'Fecha de compra',
      ayuda: 'Define en qué resumen de la tarjeta entra. En cuotas, es la fecha de la cuota 1.',
    }
  return { titulo: 'Fecha de pago' }
}

// "$ 120.000 · US$ 9,99" (los dólares solo si hay).
// Si solo hay dólares, no muestra "$ 0".
export function totalPesosDolares({ ARS, USD }) {
  return [ARS || !USD ? formatearMoneda(ARS, 'ARS') : null, USD ? formatearMoneda(USD, 'USD') : null]
    .filter(Boolean)
    .join(' · ')
}

// Total de una sección por moneda: "$ 45.000 · US$ 20" (los dólares solo si hay).
export function totalTexto(movs, sumar) {
  const ars = sumar(movs, 'ARS')
  const usd = sumar(movs, 'USD')
  return [formatearMoneda(ars, 'ARS'), usd ? formatearMoneda(usd, 'USD') : null].filter(Boolean).join(' · ')
}
