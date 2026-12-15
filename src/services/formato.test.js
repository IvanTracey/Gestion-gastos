import { describe, expect, it } from 'vitest'
import { montoATexto, opcionDeFecha, esFutura, etiquetaDia, resolverFecha, fechaAInput, inicioDeMes, mismoDia, nombreMes, sumarMeses, fechaDesdeInput, formatearEntradaMonto, formatearMoneda, parsearMonto } from './formato.js'

describe('formatearEntradaMonto', () => {
  it('agrega los puntos de miles mientras se tipea', () => {
    expect(formatearEntradaMonto('12500')).toBe('12.500')
    expect(formatearEntradaMonto('1.2345', '1.234')).toBe('12.345')
    expect(formatearEntradaMonto('1234567,5')).toBe('1.234.567,5')
  })

  it('acepta como máximo dos decimales y una sola coma', () => {
    expect(formatearEntradaMonto('12,505')).toBe('12,50')
    expect(formatearEntradaMonto('12,5,3')).toBe('12,53')
  })

  it('toma el punto recién tipeado como coma decimal', () => {
    expect(formatearEntradaMonto('12.', '12')).toBe('12,')
    expect(formatearEntradaMonto('1.500.', '1.500')).toBe('1.500,')
  })

  it('saca letras y ceros a la izquierda', () => {
    expect(formatearEntradaMonto('00a7b')).toBe('7')
    expect(formatearEntradaMonto(',5')).toBe('0,5')
    expect(formatearEntradaMonto('')).toBe('')
  })
})

describe('parsearMonto', () => {
  it('convierte el formato argentino en número', () => {
    expect(parsearMonto('12.500,50')).toBe(12500.5)
    expect(parsearMonto('7')).toBe(7)
    expect(parsearMonto('12,')).toBe(12)
  })

  it('devuelve NaN si no hay un número', () => {
    expect(parsearMonto('')).toBeNaN()
    expect(parsearMonto(',')).toBeNaN()
  })
})

describe('formatearMoneda', () => {
  it('los pesos van sin decimales, redondeados', () => {
    expect(formatearMoneda(12500.5, 'ARS')).toBe('$ 12.501')
    expect(formatearMoneda(1250000, 'ARS')).toBe('$ 1.250.000')
  })

  it('los dólares muestran centavos solo si los hay', () => {
    expect(formatearMoneda(30, 'USD')).toBe('US$ 30')
    expect(formatearMoneda(9.99, 'USD')).toBe('US$ 9,99')
    expect(formatearMoneda(1234.5, 'USD')).toBe('US$ 1.234,50')
  })
})

describe('fechas de los inputs', () => {
  it('ida y vuelta sin correrse de día', () => {
    const fecha = fechaDesdeInput('2026-12-09')
    expect(fecha.getDate()).toBe(9)
    expect(fechaAInput(fecha)).toBe('2026-12-09')
  })
})

describe('meses y días', () => {
  const hoy = new Date(2026, 11, 10, 15)

  it('navega entre meses, también al cambiar de año', () => {
    expect(inicioDeMes(hoy)).toEqual(new Date(2026, 11, 1))
    expect(sumarMeses(hoy, 1)).toEqual(new Date(2027, 0, 1))
    expect(sumarMeses(hoy, -12)).toEqual(new Date(2025, 11, 1))
    expect(nombreMes(hoy)).toBe('Diciembre 2026')
  })

  it('nombra los días como en una conversación', () => {
    expect(etiquetaDia(new Date(2026, 11, 10, 8), hoy)).toBe('Hoy')
    expect(etiquetaDia(new Date(2026, 11, 9, 23), hoy)).toBe('Ayer')
    expect(etiquetaDia(new Date(2026, 11, 3, 12), hoy)).toBe('Jueves 3 de diciembre')
  })
})

describe('mismoDia (para useHoy)', () => {
  it('mismo día a distinta hora: sí', () => {
    expect(mismoDia(new Date(2026, 11, 14, 0, 1), new Date(2026, 11, 14, 23, 59))).toBe(true)
  })
  it('pasada la medianoche o en otro mes: no', () => {
    expect(mismoDia(new Date(2026, 11, 14, 23, 59), new Date(2026, 11, 15, 0, 1))).toBe(false)
    expect(mismoDia(new Date(2026, 10, 14), new Date(2026, 11, 14))).toBe(false)
  })
})

describe('esFutura y resolverFecha', () => {
  const hoy = new Date(2026, 11, 11, 10)

  it('hoy (a cualquier hora) no es futuro; mañana sí', () => {
    expect(esFutura(new Date(2026, 11, 11, 23, 30), hoy)).toBe(false)
    expect(esFutura(new Date(2026, 11, 10), hoy)).toBe(false)
    expect(esFutura(new Date(2026, 11, 12, 0, 5), hoy)).toBe(true)
  })

  it('resuelve Hoy, Ayer y Otra, y rechaza fechas futuras', () => {
    expect(resolverFecha('ayer', '', hoy).getDate()).toBe(10)
    expect(resolverFecha('otra', '2026-12-01', hoy).getDate()).toBe(1)
    expect(() => resolverFecha('otra', '2026-12-20', hoy)).toThrow('no puede ser futura')
    expect(() => resolverFecha('otra', '', hoy)).toThrow('Elegí la fecha')
  })
})

describe('para editar', () => {
  it('montoATexto pasa un monto guardado al formato del campo', () => {
    expect(montoATexto(1500.5)).toBe('1.500,5')
    expect(montoATexto(450000)).toBe('450.000')
  })

  it('opcionDeFecha elige Hoy, Ayer u Otra', () => {
    const hoy = new Date(2026, 11, 11, 10)
    expect(opcionDeFecha(new Date(2026, 11, 11, 22), hoy).cuando).toBe('hoy')
    expect(opcionDeFecha(new Date(2026, 11, 10, 8), hoy).cuando).toBe('ayer')
    expect(opcionDeFecha(new Date(2026, 11, 2, 12), hoy)).toEqual({ cuando: 'otra', fechaOtra: '2026-12-02' })
  })
})
