import { describe, expect, it } from 'vitest'
import { armarCuotas, cuotasQueVienen, cuotasVencidas, textoCuota, validarCuotas, valoresDeCuotas } from './cuotas.js'

const f = (a, m, d, h = 0) => new Date(a, m - 1, d, h)

describe('valor de cada cuota', () => {
  it('divide el total y la última se ajusta para que sume justo', () => {
    expect(valoresDeCuotas(300000, 12)).toEqual(Array(12).fill(25000))
    expect(valoresDeCuotas(100, 3)).toEqual([33.33, 33.33, 33.34])
    // El ejemplo del Excel de Ivan: 44.957 en 3 cuotas.
    const v = valoresDeCuotas(44957, 3)
    expect(v).toEqual([14985.66, 14985.66, 14985.68])
    expect(Math.round(v.reduce((a, b) => a + b, 0) * 100) / 100).toBe(44957)
  })
})

describe('armar las cuotas de una compra', () => {
  it('una por mes, el mismo día y a la misma hora que la compra', () => {
    const cuotas = armarCuotas({ total: 90000, cuotas: 3, fecha: f(2026, 12, 10, 15) })
    expect(cuotas.map((c) => [c.cuota, c.monto, c.fecha])).toEqual([
      [1, 30000, f(2026, 12, 10, 15)],
      [2, 30000, f(2027, 1, 10, 15)],
      [3, 30000, f(2027, 2, 10, 15)],
    ])
  })

  it('si el día no existe en un mes, usa el último (31 de enero → 28 de febrero)', () => {
    const cuotas = armarCuotas({ total: 200, cuotas: 2, fecha: f(2027, 1, 31) })
    expect(cuotas[1].fecha).toEqual(f(2027, 2, 28))
  })

  it('con cuotas ya pagadas, crea solo las que faltan (en su mes)', () => {
    const cuotas = armarCuotas({ total: 120000, cuotas: 12, fecha: f(2026, 8, 5), pagadasAntes: 4 })
    expect(cuotas).toHaveLength(8)
    expect(cuotas[0]).toEqual({ cuota: 5, monto: 10000, fecha: f(2026, 12, 5) })
  })
})

describe('validar lo elegido', () => {
  it('pide cuotas válidas y que falte pagar alguna', () => {
    expect(validarCuotas({ cuotas: 12, pagadasAntes: 4 })).toBe(null)
    expect(validarCuotas({ cuotas: 0 })).toBeTruthy()
    expect(validarCuotas({ cuotas: 61 })).toBeTruthy()
    expect(validarCuotas({ cuotas: 2.5 })).toBeTruthy()
    expect(validarCuotas({ cuotas: 12, pagadasAntes: 12 })).toMatch(/todas/)
  })

  it('"cuota 3/12" solo en las cuotas', () => {
    expect(textoCuota({ compra: { cuota: 3, cuotas: 12 } })).toBe('cuota 3/12')
    expect(textoCuota({})).toBe(null)
  })
})

describe('cuotas que vienen', () => {
  // Visa: cierra el 25 y vence el 5. Hoy, 16/12: el período actual cierra el 25/12.
  const visa = { id: 'visa', tipo: 'credito' }
  const guardados = [{ id: 'visa-2027-01', medioPagoId: 'visa', fechaCierre: f(2026, 12, 25), fechaVto: f(2027, 1, 5) }]
  const cuota = (id, k, n, fecha, monto, extra = {}) => ({
    tipo: 'gasto',
    estado: 'pagado',
    medioPagoId: 'visa',
    moneda: 'ARS',
    monto,
    fecha,
    concepto: id,
    compra: { id, cuota: k, cuotas: n, total: monto * n },
    ...extra,
  })

  it('suma por resumen lo que ya está comprometido, sin contar el período actual', () => {
    const movs = [
      cuota('heladera', 2, 3, f(2026, 12, 20), 100000), // cae en el actual: no se cuenta acá
      cuota('heladera', 3, 3, f(2027, 1, 20), 100000),
      cuota('valija', 2, 2, f(2027, 1, 28), 19000), // cierra 25/1: va al de marzo
    ]
    const { resumenes, compras } = cuotasQueVienen(visa, guardados, movs, f(2026, 12, 16))
    expect(resumenes.map((r) => [r.periodo.clave, r.total.ARS])).toEqual([
      ['visa-2027-02', 100000],
      ['visa-2027-03', 19000],
    ])
    expect(compras.map((c) => [c.id, c.quedan, c.monto])).toEqual([
      ['heladera', 1, 100000],
      ['valija', 1, 19000],
    ])
  })

  it('las compras de un pago (sin cuotas) no aparecen', () => {
    const movs = [{ ...cuota('x', 1, 2, f(2027, 1, 20), 5), compra: undefined }]
    expect(cuotasQueVienen(visa, guardados, movs, f(2026, 12, 16))).toEqual({ resumenes: [], compras: [] })
  })
})

describe('sugerir cuántas cuotas ya se pagaron', () => {
  // Visa: cierra el 23 y vence el 5 (como la Visa Credicoop de Ivan).
  const visa = { id: 'visa', tipo: 'credito' }
  const guardados = [{ id: 'visa-2027-01', medioPagoId: 'visa', fechaCierre: f(2026, 12, 23), fechaVto: f(2027, 1, 5) }]

  it('compra del 18/9 en 12 cuotas: al 18/12 ya vencieron los resúmenes de oct, nov y dic', () => {
    // Cuota 1 (18/9) → vence 5/10; 2 (18/10) → 5/11; 3 (18/11) → 5/12; 4 (18/12) → 5/1, todavía no.
    expect(cuotasVencidas(visa, guardados, { cuotas: 12, fecha: f(2026, 9, 18) }, f(2026, 12, 18))).toBe(3)
  })

  it('una compra de este mes: ninguna', () => {
    expect(cuotasVencidas(visa, guardados, { cuotas: 3, fecha: f(2026, 12, 10) }, f(2026, 12, 18))).toBe(0)
  })
})
