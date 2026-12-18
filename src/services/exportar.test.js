import { describe, expect, it } from 'vitest'
import {
  diasDesdeCopia,
  hojaMovimientos,
  hojaPorCategoria,
  hojaResumen,
  monedasUsadas,
  periodoExportacion,
  totalesPorMes,
} from './exportar.js'

const cats = [
  { id: 'g-super', nombre: 'Supermercado', tipo: 'gasto', subcategorias: [] },
  { id: 'g-casa', nombre: 'Casa', tipo: 'gasto', subcategorias: [{ id: 's-alq', nombre: 'Alquiler' }] },
  { id: 'i-sueldo', nombre: 'Sueldo', tipo: 'ingreso', subcategorias: [] },
]
const medios = [
  { id: 'efectivo', nombre: 'Efectivo', tipo: 'efectivo' },
  { id: 'visa', nombre: 'Visa MP', tipo: 'credito' },
]
const mov = (datos) => ({ moneda: 'ARS', estado: 'pagado', concepto: '', impactoSaldo: 0, ...datos })

const movimientos = [
  mov({ id: 'a', tipo: 'ingreso', monto: 1000000, categoriaId: 'i-sueldo', fecha: new Date(2026, 10, 1) }),
  mov({
    id: 'b',
    tipo: 'gasto',
    monto: 50000,
    categoriaId: 'g-super',
    medioPagoId: 'efectivo',
    fecha: new Date(2026, 10, 5),
  }),
  mov({
    id: 'c',
    tipo: 'gasto',
    monto: 30000,
    categoriaId: 'g-super',
    medioPagoId: 'visa',
    fecha: new Date(2026, 11, 2, 22),
  }),
  mov({
    id: 'd',
    tipo: 'gasto',
    monto: 400000,
    categoriaId: 'g-casa',
    subcategoriaId: 's-alq',
    estado: 'pendiente',
    fechaVto: new Date(2026, 11, 10),
    fecha: new Date(2026, 11, 1),
  }),
  mov({ id: 'e', tipo: 'ajuste', monto: -3200, fecha: new Date(2026, 11, 3) }),
  mov({
    id: 'f',
    tipo: 'gasto',
    monto: 9.99,
    moneda: 'USD',
    categoriaId: 'g-super',
    medioPagoId: 'visa',
    fecha: new Date(2026, 11, 4),
  }),
]

describe('exportar: totales', () => {
  it('cuenta lo pagado y cobrado, no lo agendado ni los ajustes', () => {
    const t = totalesPorMes(movimientos)
    expect(t['2026-11'].ARS).toEqual({ ingresos: 1000000, gastos: 50000 })
    expect(t['2026-12'].ARS).toEqual({ ingresos: 0, gastos: 30000 })
    expect(t['2026-12'].USD).toEqual({ ingresos: 0, gastos: 9.99 })
  })

  it('suma columnas de dólares solo si hay movimientos en dólares', () => {
    expect(monedasUsadas(movimientos)).toEqual(['ARS', 'USD'])
    expect(monedasUsadas(movimientos.filter((m) => m.moneda === 'ARS'))).toEqual(['ARS'])
  })
})

describe('exportar: hojas', () => {
  it('Resumen: un mes por fila y una fila de total', () => {
    const hoja = hojaResumen(movimientos)
    expect(hoja.data[1][0]).toBe('Noviembre 2026')
    expect(hoja.data[1][3].value).toBe(950000) // diferencia de noviembre
    const total = hoja.data[3]
    expect(total[0].value).toBe('Total')
    expect(total[2].value).toBe(80000) // gastos ARS
  })

  it('Por categoría: gastos primero, de mayor a menor, con columnas por mes', () => {
    const hoja = hojaPorCategoria(movimientos, cats)
    expect(hoja.data[0].map((c) => c.value)).toEqual([
      'Tipo',
      'Categoría',
      'Moneda',
      'Noviembre 2026',
      'Diciembre 2026',
      'Total',
    ])
    expect(hoja.data[1].slice(0, 3)).toEqual(['Gasto', 'Supermercado', 'ARS'])
    expect(hoja.data[1][5].value).toBe(80000)
    expect(hoja.data.at(-1)[1]).toBe('Sueldo')
  })

  it('Movimientos: todo el detalle, con el día local y los ids al final', () => {
    const hoja = hojaMovimientos(movimientos, cats, medios, new Date(2026, 11, 13))
    expect(hoja.data).toHaveLength(movimientos.length + 1)
    const compra = hoja.data.find((f) => f[14] === 'c')
    expect(compra[0].value.toISOString().slice(0, 10)).toBe('2026-12-02') // aunque fue a las 22 h
    expect(compra[6]).toBe('Visa MP')
    expect(compra[7]).toBe('Crédito')
    const alquiler = hoja.data.find((f) => f[14] === 'd')
    expect(alquiler[2]).toBe('Vencido') // vencía el 10 y "hoy" es 13
    expect(alquiler[4]).toBe('Alquiler')
    expect(alquiler[12].value.toISOString().slice(0, 10)).toBe('2026-12-10')
    const ajuste = hoja.data.find((f) => f[14] === 'e')
    expect(ajuste[1]).toBe('Ajuste de saldo')
    expect(ajuste[3]).toBe('')
    // Columna "Cuota" (PR #20): vacía si no es una compra en cuotas.
    expect(compra[10]).toBe('')
    const enCuotas = hojaMovimientos(
      [{ ...movimientos[0], compra: { id: 'x', cuota: 3, cuotas: 12, total: 1, fecha: new Date(), pagadasAntes: 0 } }],
      cats,
      medios,
    )
    expect(enCuotas.data[1][10]).toBe('3/12')
    // Columna "Fijo": "Sí" en el pago de un gasto o ingreso fijo.
    expect(compra[11]).toBe('')
    const deFijo = hojaMovimientos([{ ...movimientos[0], fijo: { id: 'luz', fecha: new Date() } }], cats, medios)
    expect(deFijo.data[1][11]).toBe('Sí')
  })
})

describe('exportar: período y recordatorio', () => {
  const hoy = new Date(2026, 11, 13)
  it('arma el rango y el nombre del archivo', () => {
    expect(periodoExportacion('mes', hoy).archivo).toBe('gastos-2026-12.xlsx')
    expect(periodoExportacion('anio', hoy).rango.desde).toEqual(new Date(2026, 0, 1))
    expect(periodoExportacion('todo', hoy)).toEqual({ rango: null, archivo: 'gastos-completo-2026-12-13.xlsx' })
  })

  it('cuenta los días desde la última copia', () => {
    expect(diasDesdeCopia(null, hoy)).toBeNull()
    expect(diasDesdeCopia(new Date(2026, 10, 3), hoy)).toBe(40)
  })
})
