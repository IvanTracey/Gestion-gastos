import { describe, expect, it } from 'vitest'
import { fechaAInput, fechaDesdeInput, formatearEntradaMonto, formatearMoneda, parsearMonto } from './formato.js'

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
  it('muestra el símbolo según la moneda', () => {
    expect(formatearMoneda(12500.5, 'ARS')).toBe('$ 12.500,50')
    expect(formatearMoneda(30, 'USD')).toBe('US$ 30,00')
  })
})

describe('fechas de los inputs', () => {
  it('ida y vuelta sin correrse de día', () => {
    const fecha = fechaDesdeInput('2026-12-09')
    expect(fecha.getDate()).toBe(9)
    expect(fechaAInput(fecha)).toBe('2026-12-09')
  })
})
