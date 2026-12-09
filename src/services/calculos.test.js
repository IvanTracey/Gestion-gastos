// Tests de los cálculos. Cada "it" describe un caso y verifica el resultado
// con expect(...). Se corren con `npm test`.
import { describe, expect, it } from 'vitest'
import { calcularLibre, calcularSaldo, totalPendiente, totalPorCategoria } from './calculos.js'

const medios = [
  { id: 'efectivo', tipo: 'efectivo' },
  { id: 'debito', tipo: 'cuenta' },
  { id: 'visa', tipo: 'credito' },
]

// Función de ayuda: arma un movimiento con valores por defecto.
const mov = (datos) => ({ moneda: 'ARS', estado: 'pagado', ...datos })

describe('calcularSaldo', () => {
  it('suma ingresos y resta gastos pagados con efectivo o cuenta', () => {
    const movimientos = [
      mov({ tipo: 'ingreso', monto: 1000 }),
      mov({ tipo: 'gasto', monto: 100, medioPagoId: 'efectivo' }),
      mov({ tipo: 'gasto', monto: 200, medioPagoId: 'debito' }),
    ]
    expect(calcularSaldo(movimientos, medios, 'ARS')).toBe(700)
  })

  it('no resta las compras con crédito hasta que se paga el resumen', () => {
    const movimientos = [
      mov({ tipo: 'ingreso', monto: 1000 }),
      mov({ tipo: 'gasto', monto: 300, medioPagoId: 'visa' }),
    ]
    expect(calcularSaldo(movimientos, medios, 'ARS')).toBe(1000)

    movimientos.push(mov({ tipo: 'pagoResumen', monto: 300 }))
    expect(calcularSaldo(movimientos, medios, 'ARS')).toBe(700)
  })

  it('ignora los pendientes', () => {
    const movimientos = [
      mov({ tipo: 'ingreso', monto: 1000 }),
      mov({ tipo: 'gasto', monto: 400, medioPagoId: 'efectivo', estado: 'pendiente' }),
    ]
    expect(calcularSaldo(movimientos, medios, 'ARS')).toBe(1000)
  })

  it('aplica ajustes positivos y negativos', () => {
    const movimientos = [
      mov({ tipo: 'ingreso', monto: 1000 }),
      mov({ tipo: 'ajuste', monto: -50 }),
      mov({ tipo: 'ajuste', monto: 20 }),
    ]
    expect(calcularSaldo(movimientos, medios, 'ARS')).toBe(970)
  })

  it('nunca mezcla monedas', () => {
    const movimientos = [
      mov({ tipo: 'ingreso', monto: 1000 }),
      mov({ tipo: 'ingreso', monto: 50, moneda: 'USD' }),
      mov({ tipo: 'gasto', monto: 9, moneda: 'USD', medioPagoId: 'debito' }),
    ]
    expect(calcularSaldo(movimientos, medios, 'ARS')).toBe(1000)
    expect(calcularSaldo(movimientos, medios, 'USD')).toBe(41)
  })
})

describe('totalPorCategoria', () => {
  it('incluye las compras con crédito y excluye pagos de resumen, ajustes y pendientes', () => {
    const movimientos = [
      mov({ tipo: 'gasto', monto: 100, medioPagoId: 'efectivo', categoriaId: 'super' }),
      mov({ tipo: 'gasto', monto: 300, medioPagoId: 'visa', categoriaId: 'super' }),
      mov({ tipo: 'gasto', monto: 50, medioPagoId: 'debito', categoriaId: 'transporte' }),
      mov({ tipo: 'gasto', monto: 80, medioPagoId: 'efectivo', categoriaId: 'super', estado: 'pendiente' }),
      mov({ tipo: 'pagoResumen', monto: 300 }),
      mov({ tipo: 'ajuste', monto: -20 }),
    ]
    expect(totalPorCategoria(movimientos, 'ARS')).toEqual({ super: 400, transporte: 50 })
  })
})

describe('totalPendiente y calcularLibre', () => {
  it('suma solo lo pendiente de la moneda pedida y lo resta del saldo', () => {
    const movimientos = [
      mov({ tipo: 'gasto', monto: 80, estado: 'pendiente' }),
      mov({ tipo: 'pagoResumen', monto: 120, estado: 'pendiente' }),
      mov({ tipo: 'gasto', monto: 9, estado: 'pendiente', moneda: 'USD' }),
      mov({ tipo: 'gasto', monto: 500, medioPagoId: 'efectivo' }),
    ]
    const pendiente = totalPendiente(movimientos, 'ARS')
    expect(pendiente).toBe(200)
    expect(calcularLibre(1000, pendiente)).toBe(800)
  })
})
