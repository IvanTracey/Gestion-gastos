import { describe, expect, it } from 'vitest'
import {
  buscarPorNombre,
  colorSiguiente,
  COLORES,
  faltanFechas,
  normalizarDia,
  mediosDisponibles,
  normalizar,
  opcionesVisibles,
  ordenarCategorias,
} from './opciones.js'

describe('buscarPorNombre', () => {
  const lista = [
    { id: 'a', nombre: 'Supermercado', tipo: 'gasto' },
    { id: 'b', nombre: 'Sueldo', tipo: 'ingreso' },
  ]

  it('no le importan mayúsculas, tildes ni espacios', () => {
    expect(normalizar('  Supermercádo   y  más ')).toBe('supermercado y mas')
    expect(buscarPorNombre(lista, 'SUPERMERCÁDO ')?.id).toBe('a')
  })

  it('filtra por grupo (por ejemplo, el tipo de categoría)', () => {
    expect(buscarPorNombre(lista, 'sueldo', (c) => c.tipo === 'gasto')).toBeNull()
    expect(buscarPorNombre(lista, 'sueldo', (c) => c.tipo === 'ingreso')?.id).toBe('b')
  })
})

describe('ordenarCategorias', () => {
  const categorias = [
    { id: 'otros', tipo: 'gasto', protegida: true, usos: 50, orden: 99 },
    { id: 'super', tipo: 'gasto', usos: 3, orden: 1 },
    { id: 'casa', tipo: 'gasto', usos: 10, orden: 2 },
    { id: 'salud', tipo: 'gasto', orden: 3 },
    { id: 'viejo', tipo: 'gasto', archivada: true, usos: 100, orden: 4 },
    { id: 'sueldo', tipo: 'ingreso', orden: 1 },
  ]

  it('las más usadas primero, sin archivadas ni las del otro tipo, y "Otros" al final', () => {
    expect(ordenarCategorias(categorias, 'gasto').map((c) => c.id)).toEqual(['casa', 'super', 'salud', 'otros'])
  })

  it('una categoría sin el campo "protegida" no se adelanta', () => {
    const conNueva = [...categorias, { id: 'nueva', tipo: 'gasto', orden: 9 }]
    expect(ordenarCategorias(conNueva, 'gasto').map((c) => c.id)).toEqual(['casa', 'super', 'salud', 'nueva', 'otros'])
  })
})

describe('opcionesVisibles', () => {
  const ops = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id }))

  it('muestra las primeras', () => {
    expect(opcionesVisibles(ops, 'b', 3).map((o) => o.id)).toEqual(['a', 'b', 'c'])
  })

  it('si la elegida está más abajo, la pone a la vista', () => {
    expect(opcionesVisibles(ops, 'e', 3).map((o) => o.id)).toEqual(['a', 'b', 'e'])
  })
})

describe('mediosDisponibles', () => {
  const medios = [
    { id: 'visa', nombre: 'Visa', tipo: 'credito' },
    { id: 'mp', nombre: 'Mercado Pago', tipo: 'cuenta' },
    { id: 'ef', nombre: 'Efectivo', tipo: 'efectivo' },
    { id: 'viejo', nombre: 'Banco viejo', tipo: 'cuenta', archivado: true },
  ]

  it('en los gastos aparecen todos los activos', () => {
    expect(mediosDisponibles(medios, 'gasto').map((m) => m.id)).toEqual(['ef', 'mp', 'visa'])
  })

  it('en los ingresos no aparecen las tarjetas de crédito', () => {
    expect(mediosDisponibles(medios, 'ingreso').map((m) => m.id)).toEqual(['ef', 'mp'])
  })
})

describe('colorSiguiente', () => {
  it('elige el color menos usado', () => {
    expect(colorSiguiente([])).toBe(COLORES[0])
    expect(colorSiguiente([{ color: COLORES[0] }])).toBe(COLORES[1])
  })
})

describe('normalizarDia', () => {
  it('vacío queda sin fecha y un número válido pasa como entero', () => {
    expect(normalizarDia('')).toBeNull()
    expect(normalizarDia(null)).toBeNull()
    expect(normalizarDia('15')).toBe(15)
  })

  it('rechaza días fuera de rango o con decimales', () => {
    expect(() => normalizarDia('0', 'El día de cierre')).toThrow('El día de cierre tiene que ser un número del 1 al 31')
    expect(() => normalizarDia('32')).toThrow()
    expect(() => normalizarDia('2.5')).toThrow()
  })
})

describe('faltanFechas', () => {
  it('solo aplica a tarjetas de crédito', () => {
    expect(faltanFechas({ tipo: 'credito', diaCierre: 5, diaVencimiento: null })).toBe(true)
    expect(faltanFechas({ tipo: 'credito', diaCierre: 5, diaVencimiento: 15 })).toBe(false)
    expect(faltanFechas({ tipo: 'efectivo', diaCierre: null, diaVencimiento: null })).toBe(false)
  })
})
