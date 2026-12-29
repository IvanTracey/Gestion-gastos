// Tests de los cálculos. Cada "it" describe un caso y verifica el resultado
// con expect(...). Se corren con `npm test`.
import { describe, expect, it } from 'vitest'
import {
  anteriorAlSaldo,
  agruparPorDia,
  calcularImpactoSaldo,
  calcularLibre,
  grupoDeVencimiento,
  pendientesPorMes,
  proyeccionMesSiguiente,
  calcularSaldo,
  diferenciaAjuste,
  filtrarMovimientos,
  sumarImpactos,
  sumarPartes,
  totalACobrar,
  totalAPagar,
  totalPorCategoria,
  totalComprasCredito,
  totalesPorMoneda,
  diasHasta,
  vencenPronto,
} from './calculos.js'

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
    const movimientos = [mov({ tipo: 'ingreso', monto: 1000 }), mov({ tipo: 'gasto', monto: 300, medioPagoId: 'visa' })]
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

describe('totalAPagar y totalACobrar', () => {
  it('suma solo lo pendiente de la moneda pedida', () => {
    const movimientos = [
      mov({ tipo: 'gasto', monto: 80, estado: 'pendiente' }),
      mov({ tipo: 'pagoResumen', monto: 120, estado: 'pendiente' }),
      mov({ tipo: 'gasto', monto: 9, estado: 'pendiente', moneda: 'USD' }),
      mov({ tipo: 'gasto', monto: 500, medioPagoId: 'efectivo' }),
      mov({ tipo: 'ingreso', monto: 700, estado: 'pendiente' }),
    ]
    const pendiente = totalAPagar(movimientos, 'ARS')
    expect(pendiente).toBe(200)
    expect(totalACobrar(movimientos, 'ARS')).toBe(700)
  })
})

describe('calcularImpactoSaldo', () => {
  const efectivo = { tipo: 'efectivo' }
  const visa = { tipo: 'credito' }

  it('un gasto pagado con efectivo o cuenta resta', () => {
    expect(calcularImpactoSaldo(mov({ tipo: 'gasto', monto: 500 }), efectivo)).toBe(-500)
  })

  it('un gasto con crédito no toca el saldo', () => {
    expect(calcularImpactoSaldo(mov({ tipo: 'gasto', monto: 500 }), visa)).toBe(0)
  })

  it('un pendiente no toca el saldo', () => {
    expect(calcularImpactoSaldo(mov({ tipo: 'gasto', monto: 500, estado: 'pendiente' }), efectivo)).toBe(0)
  })

  it('ingresos y ajustes suman su monto (el ajuste puede ser negativo)', () => {
    expect(calcularImpactoSaldo(mov({ tipo: 'ingreso', monto: 800 }), efectivo)).toBe(800)
    expect(calcularImpactoSaldo(mov({ tipo: 'ajuste', monto: -50 }), null)).toBe(-50)
  })

  it('el pago de resumen resta', () => {
    expect(calcularImpactoSaldo(mov({ tipo: 'pagoResumen', monto: 300 }), null)).toBe(-300)
  })
})

describe('sumarImpactos', () => {
  it('da lo mismo que calcularSaldo cuando cada movimiento guarda su impacto', () => {
    const porId = Object.fromEntries(medios.map((m) => [m.id, m]))
    const movimientos = [
      mov({ tipo: 'ingreso', monto: 1000 }),
      mov({ tipo: 'gasto', monto: 100, medioPagoId: 'efectivo' }),
      mov({ tipo: 'gasto', monto: 300, medioPagoId: 'visa' }),
      mov({ tipo: 'gasto', monto: 50, medioPagoId: 'debito', estado: 'pendiente' }),
      mov({ tipo: 'pagoResumen', monto: 300 }),
      mov({ tipo: 'ingreso', monto: 20, moneda: 'USD' }),
    ].map((m) => ({ ...m, impactoSaldo: calcularImpactoSaldo(m, porId[m.medioPagoId]) }))

    expect(sumarImpactos(movimientos, 'ARS')).toBe(calcularSaldo(movimientos, medios, 'ARS'))
    expect(sumarImpactos(movimientos, 'ARS')).toBe(600)
    expect(sumarImpactos(movimientos, 'USD')).toBe(20)
  })
})

describe('agruparPorDia', () => {
  it('junta los movimientos del mismo día, sin importar la hora', () => {
    const movimientos = [
      mov({ id: 'a', fecha: new Date(2026, 11, 10, 20) }),
      mov({ id: 'b', fecha: new Date(2026, 11, 10, 9) }),
      mov({ id: 'c', fecha: new Date(2026, 11, 8, 12) }),
    ]
    const grupos = agruparPorDia(movimientos)
    expect(grupos.map((g) => g.clave)).toEqual(['2026-12-10', '2026-12-08'])
    expect(grupos[0].movimientos.map((m) => m.id)).toEqual(['a', 'b'])
  })
})

describe('totalesPorMoneda', () => {
  it('separa lo que falta cobrar de lo que falta pagar', () => {
    const t = totalesPorMoneda([mov({ tipo: 'ingreso', monto: 300, estado: 'pendiente' })])
    expect(t.ARS).toEqual({ gastos: 0, ingresos: 0, aPagar: 0, aCobrar: 300 })
  })

  it('separa gastos, ingresos y pendientes, y no cuenta ajustes ni pagos de resumen', () => {
    const t = totalesPorMoneda([
      mov({ tipo: 'gasto', monto: 100 }),
      mov({ tipo: 'gasto', monto: 300, medioPagoId: 'visa' }),
      mov({ tipo: 'gasto', monto: 50, estado: 'pendiente' }),
      mov({ tipo: 'ingreso', monto: 1000 }),
      mov({ tipo: 'ajuste', monto: 70 }),
      mov({ tipo: 'pagoResumen', monto: 300 }),
      mov({ tipo: 'gasto', monto: 20, moneda: 'USD' }),
    ])
    expect(t.ARS).toEqual({ gastos: 400, ingresos: 1000, aPagar: 50, aCobrar: 0 })
    expect(t.USD).toEqual({ gastos: 20, ingresos: 0, aPagar: 0, aCobrar: 0 })
  })
})

describe('totalComprasCredito', () => {
  it('suma solo los gastos pagados con tarjeta de crédito, en la moneda pedida', () => {
    const movimientos = [
      mov({ tipo: 'gasto', monto: 300, medioPagoId: 'visa' }),
      mov({ tipo: 'gasto', monto: 100, medioPagoId: 'efectivo' }),
      mov({ tipo: 'gasto', monto: 50, medioPagoId: 'visa', moneda: 'USD' }),
      mov({ tipo: 'gasto', monto: 70, medioPagoId: 'visa', estado: 'pendiente' }),
    ]
    expect(totalComprasCredito(movimientos, medios, 'ARS')).toBe(300)
    expect(totalComprasCredito(movimientos, medios, 'USD')).toBe(50)
  })
})

describe('filtrarMovimientos', () => {
  const movimientos = [
    mov({ id: 'a', tipo: 'gasto', categoriaId: 'super', medioPagoId: 'efectivo' }),
    mov({ id: 'b', tipo: 'gasto', categoriaId: 'casa', medioPagoId: 'visa' }),
    mov({ id: 'c', tipo: 'gasto', categoriaId: 'casa', estado: 'pendiente', medioPagoId: null }),
    mov({ id: 'd', tipo: 'ingreso', categoriaId: 'sueldo', medioPagoId: 'debito' }),
  ]
  const ids = (filtros) => filtrarMovimientos(movimientos, filtros).map((m) => m.id)

  it('sin filtros devuelve todo', () => {
    expect(ids({})).toEqual(['a', 'b', 'c', 'd'])
  })

  it('por tipo, incluido "agendado" (lo pendiente)', () => {
    expect(ids({ tipo: 'gasto' })).toEqual(['a', 'b', 'c'])
    expect(ids({ tipo: 'ingreso' })).toEqual(['d'])
    expect(ids({ tipo: 'agendado' })).toEqual(['c'])
  })

  it('los filtros se combinan', () => {
    expect(ids({ categoriaId: 'casa' })).toEqual(['b', 'c'])
    expect(ids({ categoriaId: 'casa', medioPagoId: 'visa' })).toEqual(['b'])
  })
})

describe('ajuste de saldo', () => {
  it('suma las partes escritas e ignora las vacías', () => {
    expect(sumarPartes(['25.000', '', '180.500,50'])).toBe(205500.5)
    expect(sumarPartes(['', ''])).toBeNull()
    expect(sumarPartes(['0'])).toBe(0)
  })

  it('la diferencia es lo real menos lo que dice la app, en centavos', () => {
    expect(diferenciaAjuste(100000, 103200)).toBe(-3200)
    expect(diferenciaAjuste(0.3, 0.1)).toBe(0.2)
    expect(diferenciaAjuste(500, 500)).toBe(0)
  })
})

describe('lo agendado por mes', () => {
  const hoy = new Date(2026, 11, 14) // 14 de diciembre
  const pend = (tipo, monto, vto, moneda = 'ARS') => ({ tipo, monto, moneda, estado: 'pendiente', fechaVto: vto })
  const movs = [
    pend('gasto', 20000, new Date(2026, 10, 30)), // noviembre: vencido
    pend('gasto', 85000, new Date(2026, 11, 14)), // vence hoy: este mes, no vencido
    pend('gasto', 640000, new Date(2027, 0, 5)), // enero
    pend('gasto', 30000, new Date(2027, 2, 5)), // marzo: más adelante
    pend('ingreso', 50000, new Date(2026, 11, 1)), // cobro atrasado
    pend('ingreso', 120000, new Date(2027, 0, 2)), // cobro de enero
    pend('gasto', 10, new Date(2026, 11, 20), 'USD'), // otra moneda
    { tipo: 'gasto', monto: 999, moneda: 'ARS', estado: 'pagado', fechaVto: null }, // ya pagado
  ]

  it('clasifica por mes de vencimiento (vence hoy todavía no es vencido)', () => {
    expect(grupoDeVencimiento(new Date(2026, 11, 13), hoy)).toBe('vencido')
    expect(grupoDeVencimiento(new Date(2026, 11, 14), hoy)).toBe('actual')
    expect(grupoDeVencimiento(new Date(2026, 11, 31, 23), hoy)).toBe('actual')
    expect(grupoDeVencimiento(new Date(2027, 0, 1), hoy)).toBe('siguiente')
    expect(grupoDeVencimiento(new Date(2027, 1, 1), hoy)).toBe('masAdelante')
  })

  it('suma por mes y por lado, en una moneda', () => {
    const t = pendientesPorMes(movs, 'ARS', hoy)
    expect(t.aPagar).toEqual({ vencido: 20000, actual: 85000, siguiente: 640000, masAdelante: 30000 })
    expect(t.aCobrar).toEqual({ vencido: 50000, actual: 0, siguiente: 120000, masAdelante: 0 })
  })

  it('el libre resta lo vencido y este mes, no el que viene ni suma cobros', () => {
    const { aPagar } = pendientesPorMes(movs, 'ARS', hoy)
    expect(calcularLibre(900000, aPagar)).toBe(795000)
  })

  it('la proyección suma pagos y cobros hasta fin del mes que viene', () => {
    expect(proyeccionMesSiguiente(900000, pendientesPorMes(movs, 'ARS', hoy))).toEqual({
      pagos: 745000,
      cobros: 170000,
      resultado: 325000,
    })
  })
})

describe('los resúmenes de tarjeta cuentan como un pago más', () => {
  const hoy = new Date(2026, 11, 14)
  const resumen = (vto, ARS, USD = 0) => ({ esResumen: true, estado: 'pendiente', fechaVto: vto, montos: { ARS, USD } })
  it('entran en el mes en que vencen y en el total a pagar', () => {
    const items = [resumen(new Date(2026, 11, 20), 100000), resumen(new Date(2027, 0, 5), 50000, 10)]
    const t = pendientesPorMes(items, 'ARS', hoy)
    expect(t.aPagar.actual).toBe(100000)
    expect(t.aPagar.siguiente).toBe(50000)
    expect(pendientesPorMes(items, 'USD', hoy).aPagar.siguiente).toBe(10)
    expect(totalAPagar(items, 'ARS')).toBe(150000)
  })
})

describe('descuentos de la tarjeta (PR #18)', () => {
  const movs = [
    mov({ tipo: 'gasto', monto: 20000, categoriaId: 'super', medioPagoId: 'visa' }),
    mov({ tipo: 'descuento', monto: 3000, categoriaId: 'super', medioPagoId: 'visa' }),
    mov({ tipo: 'descuento', monto: 500, categoriaId: null, medioPagoId: 'visa' }),
  ]

  it('restan de su categoría; sin categoría, van a "descuentos"', () => {
    expect(totalPorCategoria(movs, 'ARS')).toEqual({ super: 17000, descuentos: -500 })
  })

  it('bajan lo gastado y lo comprometido con la tarjeta, pero no el saldo', () => {
    expect(totalesPorMoneda(movs).ARS.gastos).toBe(16500)
    expect(totalComprasCredito(movs, medios, 'ARS')).toBe(16500)
    expect(calcularImpactoSaldo(movs[1], medios[2])).toBe(0)
  })

  it('el filtro "Gastos" los incluye', () => {
    expect(filtrarMovimientos(movs, { tipo: 'gasto' })).toHaveLength(3)
  })
})

describe('Vence pronto (Inicio)', () => {
  const hoy = new Date(2026, 11, 29, 20)
  const pago = (id, m, d, datos = {}) => ({ id, tipo: 'gasto', fechaVto: new Date(2026, m, d, 12), ...datos })

  it('cuenta días de calendario, no horas', () => {
    expect(diasHasta(new Date(2026, 11, 30, 1), hoy)).toBe(1)
    expect(diasHasta(new Date(2026, 11, 29, 1), hoy)).toBe(0)
    expect(diasHasta(new Date(2026, 11, 28, 23), hoy)).toBe(-1)
  })

  it('lo vencido y hasta 7 días, en orden; ni lo de después ni los cobros', () => {
    const items = [
      pago('dia8', 12, 6),
      pago('dia7', 12, 5),
      pago('hoy', 11, 29),
      pago('vencido', 11, 10),
      pago('sueldo', 11, 30, { tipo: 'ingreso' }),
      { id: 'visa', esResumen: true, fechaVto: new Date(2027, 0, 2) },
    ]
    expect(vencenPronto(items, hoy).map((i) => i.id)).toEqual(['vencido', 'hoy', 'visa', 'dia7'])
  })
})

describe('Lo de antes de cargar el saldo', () => {
  const saldoDesde = { ARS: { toDate: () => new Date(2027, 0, 1, 10) } }
  const cuenta = { tipo: 'cuenta' }

  it('pregunta solo si es de un día anterior, en esa moneda y sin tarjeta', () => {
    expect(anteriorAlSaldo(saldoDesde, 'ARS', new Date(2026, 11, 31, 23), cuenta)).toEqual(new Date(2027, 0, 1, 10))
    expect(anteriorAlSaldo(saldoDesde, 'ARS', new Date(2027, 0, 1, 8), cuenta)).toBeNull() // el mismo día
    expect(anteriorAlSaldo(saldoDesde, 'USD', new Date(2026, 11, 31), cuenta)).toBeNull()
    expect(anteriorAlSaldo(saldoDesde, 'ARS', new Date(2026, 11, 31), { tipo: 'credito' })).toBeNull()
    expect(anteriorAlSaldo(undefined, 'ARS', new Date(2026, 11, 31), cuenta)).toBeNull()
  })

  it('si ya estaba en el saldo, no lo mueve', () => {
    const gasto = { tipo: 'gasto', estado: 'pagado', monto: 20000, yaEnSaldo: true }
    expect(calcularImpactoSaldo(gasto, cuenta)).toBe(0)
    expect(calcularImpactoSaldo({ ...gasto, yaEnSaldo: false }, cuenta)).toBe(-20000)
    expect(calcularImpactoSaldo({ ...gasto, tipo: 'ingreso' }, cuenta)).toBe(0)
  })
})
