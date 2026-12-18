// Arma el Excel de "Descargar mis datos". Funciones puras: reciben los datos y
// devuelven las hojas en el formato de write-excel-file (filas de celdas).
// Las tres hojas sirven a distintos usos:
//   Resumen       → vistazo rápido: ingresos, gastos y diferencia por mes.
//   Por categoría → en qué se va la plata, mes a mes (lista para graficar).
//   Movimientos   → el detalle completo, para filtrar (Datos → Filtro) o como
//                   copia. Lleva los ids al final para poder volver a
//                   importarlo más adelante.
// La versión fijada de write-excel-file (4.1.1) no arma filtros automáticos;
// las siguientes los traen pero dependen de un paquete con vulnerabilidades.

import { nombreMes } from './formato.js'
import { NOMBRES_TIPO_MEDIO } from './opciones.js'
import { textoEstado } from './presentacion.js'

const NOMBRES_TIPO = {
  gasto: 'Gasto',
  ingreso: 'Ingreso',
  pagoResumen: 'Pago de resumen',
  ajuste: 'Ajuste de saldo',
  descuento: 'Descuento o reintegro',
}
const SIMBOLO = { ARS: '$', USD: 'US$' }
const FORMATO = { ARS: '#,##0', USD: '#,##0.00' }

// Excel guarda fechas sin zona horaria. Pasamos el día local a medianoche UTC
// para que un gasto de las 22 h no aparezca al día siguiente.
const soloDia = (fecha) => new Date(Date.UTC(fecha.getFullYear(), fecha.getMonth(), fecha.getDate()))
const claveMes = (fecha) => `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}`
const redondear = (n) => Math.round(n * 100) / 100

// Lo que cuenta como gasto o ingreso del mes (igual que en el inicio):
// gastos pagados (incluye compras con tarjeta), sus descuentos (restan) e
// ingresos cobrados. Lo agendado sin pagar, los ajustes y los pagos de resumen no cuentan.
const cuentaEnTotales = (m) =>
  m.estado === 'pagado' && (m.tipo === 'gasto' || m.tipo === 'descuento' || m.tipo === 'ingreso')
// Lo que suma al total: el descuento, en negativo.
const montoEnTotales = (m) => (m.tipo === 'descuento' ? -m.monto : m.monto)

const titulo = (value) => ({ value, fontWeight: 'bold', backgroundColor: '#E8EEF4' })
const numero = (value, moneda, extra = {}) => ({ value, type: Number, format: FORMATO[moneda], ...extra })

// Monedas que aparecen en los movimientos (los pesos siempre).
export function monedasUsadas(movimientos) {
  return movimientos.some((m) => m.moneda === 'USD') ? ['ARS', 'USD'] : ['ARS']
}

// Meses con movimientos que cuentan, en orden: [{ clave, nombre }]
function mesesDe(movimientos) {
  const meses = new Map()
  for (const m of movimientos.filter(cuentaEnTotales)) {
    const clave = claveMes(m.fecha)
    if (!meses.has(clave)) meses.set(clave, nombreMes(m.fecha))
  }
  return [...meses].sort(([a], [b]) => a.localeCompare(b)).map(([clave, nombre]) => ({ clave, nombre }))
}

// Totales por mes y moneda: { 'AAAA-MM': { ARS: { ingresos, gastos }, USD: {...} } }
export function totalesPorMes(movimientos) {
  const totales = {}
  for (const m of movimientos.filter(cuentaEnTotales)) {
    const mes = (totales[claveMes(m.fecha)] ??= {})
    const t = (mes[m.moneda] ??= { ingresos: 0, gastos: 0 })
    t[m.tipo === 'ingreso' ? 'ingresos' : 'gastos'] = redondear(
      t[m.tipo === 'ingreso' ? 'ingresos' : 'gastos'] + montoEnTotales(m),
    )
  }
  return totales
}

export function hojaResumen(movimientos) {
  const monedas = monedasUsadas(movimientos)
  const meses = mesesDe(movimientos)
  const totales = totalesPorMes(movimientos)

  const encabezado = [titulo('Mes')]
  for (const mon of monedas) {
    const s = SIMBOLO[mon]
    encabezado.push(titulo(`Ingresos ${s}`), titulo(`Gastos ${s}`), titulo(`Diferencia ${s}`))
  }

  const suma = Object.fromEntries(monedas.map((mon) => [mon, { ingresos: 0, gastos: 0 }]))
  const filas = meses.map(({ clave, nombre }) => {
    const fila = [nombre]
    for (const mon of monedas) {
      const t = totales[clave]?.[mon] ?? { ingresos: 0, gastos: 0 }
      suma[mon].ingresos = redondear(suma[mon].ingresos + t.ingresos)
      suma[mon].gastos = redondear(suma[mon].gastos + t.gastos)
      fila.push(numero(t.ingresos, mon), numero(t.gastos, mon), numero(redondear(t.ingresos - t.gastos), mon))
    }
    return fila
  })

  const total = [{ value: 'Total', fontWeight: 'bold' }]
  for (const mon of monedas) {
    const t = suma[mon]
    for (const v of [t.ingresos, t.gastos, redondear(t.ingresos - t.gastos)])
      total.push(numero(v, mon, { fontWeight: 'bold' }))
  }

  return {
    sheet: 'Resumen',
    data: [
      encabezado,
      ...filas,
      ...(filas.length ? [total] : [['Sin movimientos en este período']]),
      [],
      ['Gastos: lo pagado, incluidas las compras con tarjeta. Ingresos: lo cobrado.'],
      ['No incluye lo agendado sin pagar, los pagos de resumen ni los ajustes de saldo.'],
    ],
    columns: [{ width: 18 }, ...monedas.flatMap(() => [{ width: 14 }, { width: 14 }, { width: 14 }])],
    stickyRowsCount: 1,
  }
}

export function hojaPorCategoria(movimientos, categorias) {
  const meses = mesesDe(movimientos)
  const porId = new Map(categorias.map((c) => [c.id, c]))

  // Agrupamos por tipo + categoría + moneda.
  const grupos = new Map()
  for (const m of movimientos.filter(cuentaEnTotales)) {
    // Un descuento va en el renglón de su categoría (resta); sin categoría, en "Descuentos".
    const tipo = m.tipo === 'descuento' ? 'gasto' : m.tipo
    const sinCategoria = m.tipo === 'descuento' ? 'Descuentos y reintegros' : 'Sin categoría'
    const clave = `${tipo}|${m.categoriaId ?? (m.tipo === 'descuento' ? 'descuentos' : '')}|${m.moneda}`
    let g = grupos.get(clave)
    if (!g) {
      g = {
        tipo,
        categoria: porId.get(m.categoriaId)?.nombre ?? sinCategoria,
        moneda: m.moneda,
        porMes: {},
        total: 0,
      }
      grupos.set(clave, g)
    }
    const mes = claveMes(m.fecha)
    g.porMes[mes] = redondear((g.porMes[mes] ?? 0) + montoEnTotales(m))
    g.total = redondear(g.total + montoEnTotales(m))
  }

  // Primero los gastos y después los ingresos; dentro, de mayor a menor.
  const orden = [...grupos.values()].sort(
    (a, b) =>
      (a.tipo === b.tipo ? 0 : a.tipo === 'gasto' ? -1 : 1) || a.moneda.localeCompare(b.moneda) || b.total - a.total,
  )

  return {
    sheet: 'Por categoría',
    data: [
      [titulo('Tipo'), titulo('Categoría'), titulo('Moneda'), ...meses.map((m) => titulo(m.nombre)), titulo('Total')],
      ...orden.map((g) => [
        NOMBRES_TIPO[g.tipo],
        g.categoria,
        g.moneda,
        ...meses.map((m) => numero(g.porMes[m.clave] ?? 0, g.moneda)),
        numero(g.total, g.moneda, { fontWeight: 'bold' }),
      ]),
    ],
    columns: [{ width: 10 }, { width: 22 }, { width: 8 }, ...meses.map(() => ({ width: 15 })), { width: 15 }],
    stickyRowsCount: 1,
    stickyColumnsCount: 2,
  }
}

// Columnas del detalle. Las de "ID" van al final: no hace falta mirarlas, pero
// permiten volver a importar el archivo sin duplicar nada.
export const COLUMNAS_MOVIMIENTOS = [
  ['Fecha', 12],
  ['Tipo', 15],
  ['Estado', 11],
  ['Categoría', 20],
  ['Subcategoría', 18],
  ['Concepto', 28],
  ['Medio de pago', 18],
  ['Tipo de medio', 16],
  ['Moneda', 8],
  ['Monto', 13],
  ['Cuota', 8], // "3/12" en las compras en cuotas (PR #20)
  ['Fijo', 6], // "Sí" si es el pago (o cobro) de un gasto o ingreso fijo
  ['Vence', 12],
  ['Efecto en el saldo', 16],
  ['ID (no modificar)', 22],
  ['ID categoría', 18],
  ['ID subcategoría', 18],
  ['ID medio de pago', 18],
]

export function hojaMovimientos(movimientos, categorias, medios, hoy = new Date()) {
  const cats = new Map(categorias.map((c) => [c.id, c]))
  const meds = new Map(medios.map((m) => [m.id, m]))
  const fecha = (f) => (f ? { value: soloDia(f), type: Date, format: 'dd/mm/yyyy' } : null)
  const ordenados = [...movimientos].sort((a, b) => a.fecha - b.fecha)

  const filas = ordenados.map((m) => {
    const cat = cats.get(m.categoriaId)
    const sub = cat?.subcategorias?.find((s) => s.id === m.subcategoriaId)
    const medio = meds.get(m.medioPagoId)
    return [
      fecha(m.fecha),
      NOMBRES_TIPO[m.tipo] ?? m.tipo,
      textoEstado(m, hoy) ?? '',
      m.categoriaId ? (cat?.nombre ?? 'Sin categoría') : '',
      sub?.nombre ?? '',
      m.concepto ?? '',
      medio?.nombre ?? '',
      medio ? NOMBRES_TIPO_MEDIO[medio.tipo] : '',
      m.moneda,
      numero(m.monto, m.moneda),
      m.compra ? `${m.compra.cuota}/${m.compra.cuotas}` : '',
      m.fijo ? 'Sí' : '',
      fecha(m.estado === 'pendiente' ? m.fechaVto : null),
      numero(m.impactoSaldo ?? 0, m.moneda),
      m.id,
      m.categoriaId ?? '',
      m.subcategoriaId ?? '',
      m.medioPagoId ?? '',
    ]
  })

  return {
    sheet: 'Movimientos',
    data: [COLUMNAS_MOVIMIENTOS.map(([nombre]) => titulo(nombre)), ...filas],
    columns: COLUMNAS_MOVIMIENTOS.map(([, width]) => ({ width })),
    stickyRowsCount: 1,
  }
}

export function armarHojas(movimientos, categorias, medios, hoy = new Date()) {
  return [
    hojaResumen(movimientos),
    hojaPorCategoria(movimientos, categorias),
    hojaMovimientos(movimientos, categorias, medios, hoy),
  ]
}

// Rango de fechas de cada período (null = todo) y nombre del archivo.
export function periodoExportacion(periodo, hoy = new Date()) {
  const dia = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`
  if (periodo === 'mes') {
    const desde = new Date(hoy.getFullYear(), hoy.getMonth(), 1)
    const hasta = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 1)
    return { rango: { desde, hasta }, archivo: `gastos-${claveMes(hoy)}.xlsx` }
  }
  if (periodo === 'anio') {
    const desde = new Date(hoy.getFullYear(), 0, 1)
    const hasta = new Date(hoy.getFullYear() + 1, 0, 1)
    return { rango: { desde, hasta }, archivo: `gastos-${hoy.getFullYear()}.xlsx` }
  }
  return { rango: null, archivo: `gastos-completo-${dia}.xlsx` }
}

// Pasados estos días sin copia completa, la app lo recuerda (Ajustes y Descargar).
export const DIAS_RECORDATORIO = 30

// Días desde la última copia completa (null si nunca se descargó).
export function diasDesdeCopia(ultima, hoy = new Date()) {
  if (!ultima) return null
  const fecha = typeof ultima.toDate === 'function' ? ultima.toDate() : ultima
  return Math.floor((hoy - fecha) / 86400000)
}
