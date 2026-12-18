import { describe, expect, it } from 'vitest'
import {
  claveResumen,
  cubiertoPorResumen,
  diferenciaPago,
  montoCubierto,
  resumenesPendientes,
  resumenVencidoDeCompra,
  comprasPorPeriodo,
  estadoTarjeta,
  faltanFechasTarjeta,
  historialTarjeta,
  mismoDiaMeses,
  periodoDeCompra,
  periodoDesdeDias,
  periodosDeTarjeta,
  validarFechasResumen,
  conAnteriores,
  diferenciaACargar,
  estadoConfirmacion,
  necesitaConfirmar,
  repartirPago,
  saldoAnteriorDe,
  totalEsperado,
  rangoDelPeriodo,
  resumenEnUso,
  rangoDeResumenes,
} from './tarjetas.js'

const f = (a, m, d, h = 0) => new Date(a, m - 1, d, h)
const visa = { id: 'visa', tipo: 'credito', diaCierre: null, diaVencimiento: null }
const hoy = f(2026, 12, 14)

describe('fechas', () => {
  it('repite el mismo día; si no existe, el último del mes', () => {
    expect(mismoDiaMeses(f(2026, 1, 31), 1)).toEqual(f(2026, 2, 28))
    expect(mismoDiaMeses(f(2026, 1, 31), 2)).toEqual(f(2026, 3, 31)) // no arrastra el 28
    expect(mismoDiaMeses(f(2026, 12, 25), 1)).toEqual(f(2027, 1, 25))
    expect(mismoDiaMeses(f(2026, 3, 31), -1)).toEqual(f(2026, 2, 28))
  })

  it('arma el próximo período de una tarjeta vieja desde sus días', () => {
    expect(periodoDesdeDias({ diaCierre: 25, diaVencimiento: 5 }, hoy)).toEqual({
      cierre: f(2026, 12, 25),
      vto: f(2027, 1, 5),
    })
    // Ya pasó el cierre de este mes: el próximo es el del mes que viene.
    expect(periodoDesdeDias({ diaCierre: 10, diaVencimiento: 20 }, hoy)).toEqual({
      cierre: f(2027, 1, 10),
      vto: f(2027, 1, 20),
    })
    expect(periodoDesdeDias({ diaCierre: null, diaVencimiento: 5 }, hoy)).toBeNull()
  })

  it('una clave por tarjeta y mes de vencimiento', () => {
    expect(claveResumen('visa', f(2027, 1, 5))).toBe('visa-2027-01')
  })

  it('valida las fechas cargadas a mano', () => {
    expect(validarFechasResumen(f(2026, 12, 25), f(2027, 1, 5))).toBeNull()
    expect(validarFechasResumen(f(2026, 12, 25), f(2026, 12, 20))).toMatch('después')
    expect(validarFechasResumen(f(2026, 12, 25), f(2027, 2, 5))).toMatch('más de un mes')
    expect(validarFechasResumen(null, f(2027, 1, 5))).toMatch('Completá')
  })
})

describe('períodos', () => {
  const guardados = [{ id: 'visa-2027-01', medioPagoId: 'visa', fechaCierre: f(2026, 12, 25), fechaVto: f(2027, 1, 5) }]
  const rango = { desde: f(2026, 10, 1), hasta: f(2027, 2, 1) }

  it('repite hacia atrás y hacia adelante desde el guardado, cubriendo todo el rango', () => {
    const ps = periodosDeTarjeta(visa, guardados, rango, hoy)
    // Cubre del 1/10 al 1/2: desde el que cierra antes del 1/10 hasta el que cierra después del 1/2.
    expect(ps.map((p) => [p.clave, p.cierre.getDate(), p.guardado])).toEqual([
      ['visa-2026-10', 25, false],
      ['visa-2026-11', 25, false],
      ['visa-2026-12', 25, false],
      ['visa-2027-01', 25, true],
      ['visa-2027-02', 25, false],
      ['visa-2027-03', 25, false],
    ])
    expect(ps[3].inicio).toEqual(f(2026, 11, 25))
  })

  it('respeta un período corrido entre dos guardados', () => {
    const corridos = [
      ...guardados,
      { id: 'visa-2027-03', medioPagoId: 'visa', fechaCierre: f(2027, 2, 22), fechaVto: f(2027, 3, 4) },
    ]
    const ps = periodosDeTarjeta(visa, corridos, { desde: f(2026, 12, 1), hasta: f(2027, 3, 1) }, hoy)
    const cierres = ps.map((p) => `${p.cierre.getMonth() + 1}/${p.cierre.getDate()}`)
    expect(cierres).toContain('1/25')
    expect(cierres).toContain('2/22')
    expect(cierres).not.toContain('2/25')
  })

  it('una tarjeta vieja sin guardados usa sus días; sin nada, no hay períodos', () => {
    const vieja = { ...visa, diaCierre: 25, diaVencimiento: 5 }
    expect(periodosDeTarjeta(vieja, [], rango, hoy).length).toBeGreaterThan(2)
    expect(periodosDeTarjeta(visa, [], rango, hoy)).toEqual([])
    expect(faltanFechasTarjeta(visa, [])).toBe(true)
    expect(faltanFechasTarjeta(vieja, [])).toBe(false)
    expect(faltanFechasTarjeta(visa, guardados)).toBe(false)
  })

  it('una compra del día de cierre entra en ese resumen; la del día siguiente, en el próximo', () => {
    const ps = periodosDeTarjeta(visa, guardados, rango, hoy)
    expect(periodoDeCompra(ps, f(2026, 12, 25, 22)).clave).toBe('visa-2027-01')
    expect(periodoDeCompra(ps, f(2026, 12, 26, 9)).clave).toBe('visa-2027-02')
  })
})

describe('compras y estado de la tarjeta', () => {
  const guardados = [{ id: 'visa-2027-01', medioPagoId: 'visa', fechaCierre: f(2026, 12, 25), fechaVto: f(2027, 1, 5) }]
  const compra = (monto, fecha, extra = {}) => ({
    tipo: 'gasto',
    estado: 'pagado',
    medioPagoId: 'visa',
    moneda: 'ARS',
    monto,
    fecha,
    ...extra,
  })
  const movs = [
    compra(30000, f(2026, 11, 20)), // período que cerró el 25/11 (vence 5/12)
    compra(50000, f(2026, 12, 1)), // período actual
    compra(70000, f(2026, 12, 10)),
    compra(9.99, f(2026, 12, 12), { moneda: 'USD' }),
    compra(1000, f(2026, 12, 2), { medioPagoId: 'otra' }), // otra tarjeta
    compra(5000, f(2026, 12, 3), { estado: 'pendiente' }), // agendado: no es compra
  ]

  it('suma por período y moneda, solo las compras de esa tarjeta', () => {
    const ps = periodosDeTarjeta(visa, guardados, { desde: f(2026, 10, 1), hasta: f(2027, 2, 1) }, hoy)
    const t = comprasPorPeriodo(ps, movs, 'visa')
    expect(t['visa-2027-01']).toMatchObject({ ARS: 120000, USD: 9.99 })
    expect(t['visa-2027-01'].compras).toHaveLength(3)
    expect(t['visa-2026-12'].ARS).toBe(30000)
  })

  it('la card muestra el período actual y el cerrado que todavía no venció', () => {
    // 3 de diciembre: el resumen que cerró el 25/11 vence el 5/12 → a pagar.
    const e = estadoTarjeta(visa, guardados, movs, f(2026, 12, 3))
    expect(e.cerrado.periodo.clave).toBe('visa-2026-12')
    expect(e.cerrado.ARS).toBe(30000)
    expect(e.actual.periodo.clave).toBe('visa-2027-01')
    // 14 de diciembre: ese resumen ya venció; queda solo el actual.
    expect(estadoTarjeta(visa, guardados, movs, hoy).cerrado).toBeNull()
  })

  it('sin fechas, lo avisa', () => {
    expect(estadoTarjeta(visa, [], movs, hoy)).toEqual({ sinFechas: true })
  })
})

describe('el resumen como pago', () => {
  const visa = { id: 'visa', tipo: 'credito', nombre: 'Visa MP' }
  const guardados = [{ id: 'visa-2027-01', medioPagoId: 'visa', fechaCierre: f(2026, 12, 25), fechaVto: f(2027, 1, 5) }]
  const compra = (monto, fecha, moneda = 'ARS') => ({
    tipo: 'gasto',
    estado: 'pagado',
    medioPagoId: 'visa',
    moneda,
    monto,
    fecha,
  })
  const pago = (periodoId, cubreMoneda, cubreMonto, extra = {}) => ({
    tipo: 'pagoResumen',
    estado: 'pagado',
    periodoId,
    cubreMoneda,
    cubreMonto,
    moneda: 'ARS',
    monto: cubreMonto,
    fecha: f(2026, 12, 5),
    ...extra,
  })
  const hoy3 = f(2026, 12, 3) // el resumen que cerró el 25/11 vence el 5/12

  it('lista el resumen cerrado y el abierto, con lo que falta pagar', () => {
    const movs = [compra(30000, f(2026, 11, 20)), compra(50000, f(2026, 12, 1)), compra(9.99, f(2026, 11, 22), 'USD')]
    const r = resumenesPendientes([visa], guardados, movs, hoy3)
    expect(r.map((x) => [x.periodo.clave, x.abierto, x.montos])).toEqual([
      ['visa-2026-12', false, { ARS: 30000, USD: 9.99 }],
      ['visa-2027-01', true, { ARS: 50000, USD: 0 }],
    ])
  })

  it('un pago parcial deja el resto pendiente; uno total lo saca', () => {
    const movs = [compra(30000, f(2026, 11, 20)), pago('visa-2026-12', 'ARS', 10000)]
    expect(resumenesPendientes([visa], guardados, movs, hoy3)[0].montos.ARS).toBe(20000)
    const pagado = [compra(30000, f(2026, 11, 20)), pago('visa-2026-12', 'ARS', 30000)]
    expect(resumenesPendientes([visa], guardados, pagado, hoy3)).toEqual([])
  })

  it('la parte en dólares pagada con pesos cancela los dólares', () => {
    const movs = [
      compra(9.99, f(2026, 11, 22), 'USD'),
      pago('visa-2026-12', 'USD', 9.99, { moneda: 'ARS', monto: 14800 }),
    ]
    expect(cubiertoPorResumen(movs)['visa-2026-12']).toEqual({ ARS: 0, USD: 9.99 })
    expect(resumenesPendientes([visa], guardados, movs, hoy3)).toEqual([])
  })

  it('"Ya estaba pagado" lo saca sin necesitar un pago', () => {
    const marcado = [
      ...guardados,
      {
        id: 'visa-2026-12',
        medioPagoId: 'visa',
        fechaCierre: f(2026, 11, 25),
        fechaVto: f(2026, 12, 5),
        pagadoAntes: true,
      },
    ]
    const r = resumenesPendientes([visa], marcado, [compra(30000, f(2026, 11, 20))], hoy3)
    expect(r).toEqual([])
  })

  it('no lista tarjetas sin fechas ni resúmenes sin compras', () => {
    expect(resumenesPendientes([{ ...visa, id: 'nx' }], guardados, [compra(1, f(2026, 12, 1))], hoy3)).toEqual([])
    expect(resumenesPendientes([visa], guardados, [], hoy3)).toEqual([])
  })

  it('cuánto cancela un pago según la diferencia', () => {
    expect(diferenciaPago(130000, 120000)).toBe(10000)
    expect(montoCubierto(120000, 120000)).toBe(120000)
    expect(montoCubierto(50000, 120000)).toBe(50000) // parcial: el resto sigue pendiente
    // Descuento (PR #18): se carga un descuento de 10.000, el resumen baja a 110.000 y se cancela lo pagado.
    expect(montoCubierto(110000, 120000)).toBe(110000)
    expect(montoCubierto(130000, 120000)).toBe(130000) // de más: se carga un gasto por la diferencia
  })
})

describe('compras cargadas en un resumen ya vencido', () => {
  const visa = { id: 'visa', tipo: 'credito', nombre: 'Visa MP' }
  const guardados = [{ id: 'visa-2027-01', medioPagoId: 'visa', fechaCierre: f(2026, 12, 25), fechaVto: f(2027, 1, 5) }]
  const hoy = f(2026, 12, 14)

  it('detecta si la fecha de compra cae en un resumen que ya venció', () => {
    // 20/11 → resumen que cerró el 25/11 y venció el 5/12: ya venció.
    expect(resumenVencidoDeCompra(visa, guardados, f(2026, 11, 20, 12), hoy).clave).toBe('visa-2026-12')
    // 1/12 → resumen que vence el 5/1: todavía no.
    expect(resumenVencidoDeCompra(visa, guardados, f(2026, 12, 1, 12), hoy)).toBeNull()
    expect(resumenVencidoDeCompra({ id: 'mp', tipo: 'cuenta' }, guardados, f(2026, 11, 20), hoy)).toBeNull()
  })

  it('una compra marcada como ya pagada no queda pendiente; las demás del resumen sí', () => {
    const compra = (monto, extra = {}) => ({
      tipo: 'gasto',
      estado: 'pagado',
      medioPagoId: 'visa',
      moneda: 'ARS',
      monto,
      fecha: f(2026, 11, 20, 12),
      ...extra,
    })
    const r = resumenesPendientes([visa], guardados, [compra(30000, { yaPagada: true }), compra(5000)], hoy)
    expect(r.map((x) => [x.periodo.clave, x.montos.ARS])).toEqual([['visa-2026-12', 5000]])
    expect(resumenesPendientes([visa], guardados, [compra(30000, { yaPagada: true })], hoy)).toEqual([])
  })
})

describe('resúmenes anteriores', () => {
  const visa = { id: 'visa', tipo: 'credito', nombre: 'Visa MP' }
  const guardados = [{ id: 'visa-2027-01', medioPagoId: 'visa', fechaCierre: f(2026, 12, 25), fechaVto: f(2027, 1, 5) }]
  const compra = (monto, fecha, extra = {}) => ({
    tipo: 'gasto',
    estado: 'pagado',
    medioPagoId: 'visa',
    moneda: 'ARS',
    monto,
    fecha,
    ...extra,
  })
  const pago = (periodoId, cubreMonto) => ({
    tipo: 'pagoResumen',
    estado: 'pagado',
    periodoId,
    cubreMoneda: 'ARS',
    cubreMonto,
    moneda: 'ARS',
    monto: cubreMonto,
    fecha: f(2026, 11, 3),
  })

  it('lista los vencidos con compras, del más reciente al más antiguo, con su estado', () => {
    const movs = [
      compra(10000, f(2026, 9, 10)), // resumen que vence 5/10 (pagado)
      pago('visa-2026-10', 10000),
      compra(20000, f(2026, 10, 10)), // vence 5/11 (falta)
      compra(5000, f(2026, 11, 10), { yaPagada: true }), // vence 5/12 (ya pagada al cargarla)
      compra(7000, f(2026, 12, 10)), // vence 5/1: todavía no venció → no va en el historial
    ]
    const h = historialTarjeta(visa, guardados, movs, f(2026, 6, 1), f(2026, 12, 14))
    expect(h.map((r) => [r.periodo.clave, r.estado, r.total.ARS, r.falta.ARS])).toEqual([
      ['visa-2026-12', 'pagado', 5000, 0],
      ['visa-2026-11', 'pendiente', 20000, 20000],
      ['visa-2026-10', 'pagado', 10000, 0],
    ])
  })

  it('"Ya estaba pagado" se distingue', () => {
    const marcados = [
      ...guardados,
      {
        id: 'visa-2026-11',
        medioPagoId: 'visa',
        fechaCierre: f(2026, 10, 25),
        fechaVto: f(2026, 11, 5),
        pagadoAntes: true,
      },
    ]
    const h = historialTarjeta(visa, marcados, [compra(20000, f(2026, 10, 10))], f(2026, 6, 1), f(2026, 12, 14))
    expect(h[0].estado).toBe('antes')
  })
})

describe('confirmar el resumen con el del banco (PR #18)', () => {
  // Visa: cierra el 25 y vence el 5. Hoy, 3/12: el de nov (vence 5/12) está cerrado.
  const guardados = [
    { id: 'visa-2026-12', medioPagoId: 'visa', fechaCierre: f(2026, 11, 25), fechaVto: f(2026, 12, 5) },
  ]
  const compra = (monto, fecha, extra = {}) => ({
    tipo: 'gasto',
    estado: 'pagado',
    medioPagoId: 'visa',
    moneda: 'ARS',
    monto,
    fecha,
    ...extra,
  })
  const descuento = (monto, fecha) => ({ ...compra(monto, fecha), tipo: 'descuento' })
  const hoy3 = f(2026, 12, 3)
  const confirmado = (totalBanco, saldoAnterior = { ARS: 0, USD: 0 }) => [
    { ...guardados[0], totalBanco, saldoAnterior },
  ]

  it('un descuento achica el resumen', () => {
    const movs = [compra(30000, f(2026, 11, 20)), descuento(3000, f(2026, 11, 25))]
    const [r] = resumenesPendientes([visa], guardados, movs, hoy3)
    expect(r.total.ARS).toBe(27000)
    expect(r.montos.ARS).toBe(27000)
  })

  it('cerrado y sin confirmar: hay que confirmarlo antes de pagar; abierto: no', () => {
    const movs = [compra(30000, f(2026, 11, 20)), compra(5000, f(2026, 12, 1))]
    const [cerrado, abierto] = resumenesPendientes([visa], guardados, movs, hoy3)
    expect(cerrado.confirmacion).toBe('falta')
    expect(necesitaConfirmar(cerrado)).toBe(true)
    expect(abierto.confirmacion).toBe(null)
    expect(necesitaConfirmar(abierto)).toBe(false)
  })

  it('confirmado: coincide; si después se carga otra compra, "cambió"', () => {
    const movs = [compra(30000, f(2026, 11, 20))]
    const banco = { ARS: 30000, USD: 0 }
    expect(resumenesPendientes([visa], confirmado(banco), movs, hoy3)[0].confirmacion).toBe('ok')
    const conOtra = [...movs, compra(1000, f(2026, 11, 21))]
    const [r] = resumenesPendientes([visa], confirmado(banco), conOtra, hoy3)
    expect(r.confirmacion).toBe('cambio')
    expect(necesitaConfirmar(r)).toBe(true)
  })

  it('el saldo anterior que se incluyó al confirmar no cuenta como diferencia', () => {
    const periodo = { totalBanco: { ARS: 50000, USD: 0 }, saldoAnterior: { ARS: 20000, USD: 0 } }
    expect(estadoConfirmacion(periodo, { ARS: 30000, USD: 0 })).toBe('ok')
    expect(estadoConfirmacion(periodo, { ARS: 50000, USD: 0 })).toBe('cambio')
    expect(estadoConfirmacion({}, { ARS: 1, USD: 0 })).toBe('falta')
  })

  it('suma lo que quedó sin pagar del resumen anterior', () => {
    // Hoy 27/12: el resumen de dic (cerró el 25/12, vence el 5/1) está cerrado y el de nov
    // (venció el 5/12) quedó con 20.000 sin pagar: el banco los suma.
    const hoy27 = f(2026, 12, 27)
    const movs = [compra(20000, f(2026, 11, 20)), compra(30000, f(2026, 12, 10))]
    const items = resumenesPendientes([visa], guardados, movs, hoy27)
    const dic = items.find((r) => r.periodo.clave === 'visa-2027-01')
    expect(saldoAnteriorDe(dic)).toEqual({ ARS: 20000, USD: 0 })
    expect(totalEsperado(dic)).toEqual({ ARS: 50000, USD: 0 })
    // Para pagar: lo que falta de los dos, y "soloEste" para repartir.
    const paraPagar = conAnteriores(dic)
    expect(paraPagar.montos.ARS).toBe(50000)
    expect(paraPagar.soloEste.ARS).toBe(30000)
  })

  it('reparte un pago: primero lo más viejo, y la plata en la misma proporción', () => {
    const viejo = { periodo: { clave: 'nov' }, montos: { ARS: 20000, USD: 0 } }
    const nuevo = { periodo: { clave: 'dic' }, montos: { ARS: 30000, USD: 0 } }
    const pago = { moneda: 'ARS', monto: 50000, cubreMoneda: 'ARS', cubreMonto: 50000 }
    expect(repartirPago([viejo, nuevo], pago).map((p) => [p.periodo.clave, p.cubreMonto, p.monto])).toEqual([
      ['nov', 20000, 20000],
      ['dic', 30000, 30000],
    ])
    // Pago parcial: alcanza para el viejo y una parte del nuevo.
    const parcial = { moneda: 'ARS', monto: 25000, cubreMoneda: 'ARS', cubreMonto: 25000 }
    expect(repartirPago([viejo, nuevo], parcial).map((p) => [p.periodo.clave, p.cubreMonto])).toEqual([
      ['nov', 20000],
      ['dic', 5000],
    ])
    // Dólares pagados con pesos: los pesos se reparten como los dólares que cancelan.
    const usd = {
      moneda: 'ARS',
      monto: 30000,
      cubreMoneda: 'USD',
      cubreMonto: 30,
    }
    const viejoUsd = { periodo: { clave: 'nov' }, montos: { ARS: 0, USD: 10 } }
    const nuevoUsd = { periodo: { clave: 'dic' }, montos: { ARS: 0, USD: 20 } }
    expect(repartirPago([viejoUsd, nuevoUsd], usd).map((p) => [p.cubreMonto, p.monto])).toEqual([
      [10, 10000],
      [20, 20000],
    ])
  })

  it('qué se carga por cada diferencia', () => {
    const ids = { cargos: 'g-cargos', otros: 'g-otros' }
    expect(diferenciaACargar(0, 'ARS', null, ids)).toEqual({})
    expect(diferenciaACargar(500, 'ARS', null, ids).error).toBeTruthy()
    expect(diferenciaACargar(500, 'ARS', { motivo: 'cargos' }, ids)).toEqual({
      gasto: { monto: 500, moneda: 'ARS', categoriaId: 'g-cargos', subcategoriaId: null, concepto: '' },
    })
    expect(diferenciaACargar(500, 'ARS', { motivo: 'faltante' }, ids).error).toMatch(/categoría/)
    expect(diferenciaACargar(-3000, 'ARS', { motivo: 'descuento', concepto: ' Promo super ' }, ids)).toEqual({
      descuento: { monto: 3000, moneda: 'ARS', categoriaId: null, subcategoriaId: null, concepto: 'Promo super' },
    })
    // Un gasto que faltaba, con subcategoría.
    expect(
      diferenciaACargar(800, 'ARS', { motivo: 'faltante', categoriaId: 'super', subcategoriaId: 'verduleria' }, ids),
    ).toEqual({
      gasto: { monto: 800, moneda: 'ARS', categoriaId: 'super', subcategoriaId: 'verduleria', concepto: '' },
    })
    expect(diferenciaACargar(-3000, 'ARS', { motivo: 'parcial' }, ids)).toEqual({})
    expect(diferenciaACargar(-3000, 'ARS', { motivo: 'revisar' }, ids).error).toBeTruthy()
  })
})

describe('"Ese resumen ya lo pagué" (PR #18)', () => {
  const compra = (datos) => ({
    tipo: 'gasto',
    estado: 'pagado',
    medioPagoId: 'visa',
    moneda: 'ARS',
    monto: 10,
    ...datos,
  })

  it('si el resumen tiene compras sin marcar como pagadas, se está usando: la compra nueva se suma a lo que falta', () => {
    expect(resumenEnUso([compra({ id: 'a' })], 'visa')).toBe(true)
  })

  it('sin compras, o todas ya pagadas: carga de datos viejos, se da por pagada', () => {
    expect(resumenEnUso([], 'visa')).toBe(false)
    expect(resumenEnUso([compra({ id: 'a', yaPagada: true })], 'visa')).toBe(false)
    // Otra tarjeta, un ingreso o la misma compra que se está editando no cuentan.
    expect(resumenEnUso([compra({ id: 'a', medioPagoId: 'master' })], 'visa')).toBe(false)
    expect(resumenEnUso([compra({ id: 'a', tipo: 'ingreso' })], 'visa')).toBe(false)
    expect(resumenEnUso([compra({ id: 'a' })], 'visa', 'a')).toBe(false)
  })

  it('el rango de un período va del día después del cierre anterior al fin del día de cierre', () => {
    const { desde, hasta } = rangoDelPeriodo({ inicio: f(2026, 10, 23), cierre: f(2026, 11, 23) })
    expect(desde).toEqual(new Date(2026, 9, 24))
    expect(hasta).toEqual(new Date(2026, 10, 24))
  })
})

describe('qué se lee para los resúmenes (arreglo tras el PR #20)', () => {
  const visa = { id: 'visa', tipo: 'credito', nombre: 'Visa MP' }
  // Cierra el 3/1: el período abierto el 18/12 termina el mes que viene.
  const guardados = [{ id: 'visa-2027-01', medioPagoId: 'visa', fechaCierre: f(2027, 1, 3), fechaVto: f(2027, 1, 13) }]
  const hoy18 = f(2026, 12, 18)
  const cuota = (k, fecha) => ({
    tipo: 'gasto',
    estado: 'pagado',
    medioPagoId: 'visa',
    moneda: 'ARS',
    monto: 10000,
    fecha,
    compra: { id: 'tele', cuota: k, cuotas: 6, total: 60000, fecha: f(2026, 12, 2), pagadasAntes: 0 },
  })

  it('lee hasta el fin del mes siguiente', () => {
    expect(rangoDeResumenes(hoy18)).toEqual({ desde: f(2026, 7, 1), hasta: f(2027, 2, 1) })
    expect(rangoDeResumenes(f(2026, 12, 31)).hasta).toEqual(f(2027, 2, 1))
  })

  it('una cuota con fecha del mes que viene suma al resumen abierto', () => {
    // Compra del 2/12 en 6 cuotas: la 1 cae en el resumen que cerró el 3/12 y
    // la 2 (2/1) en el abierto, que cierra el 3/1.
    const todas = [cuota(1, f(2026, 12, 2)), cuota(2, f(2027, 1, 2))]
    const leer = ({ desde, hasta }) => todas.filter((m) => m.fecha >= desde && m.fecha < hasta)
    const abierto = (movs) => resumenesPendientes([visa], guardados, movs, hoy18).find((r) => r.abierto)

    expect(abierto(leer(rangoDeResumenes(hoy18)))).toMatchObject({
      periodo: { clave: 'visa-2027-01' },
      montos: { ARS: 10000, USD: 0 },
    })
    // Con el rango viejo (hasta fin de mes) la cuota 2 no se leía y el resumen abierto no aparecía.
    expect(abierto(leer({ desde: f(2026, 7, 1), hasta: f(2027, 1, 1) }))).toBeUndefined()
  })
})
