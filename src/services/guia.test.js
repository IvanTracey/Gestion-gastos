import { describe, expect, it } from 'vitest'
import { primerosPasos } from './guia.js'

const datos = (cambios = {}) => ({ perfil: {}, fijos: [], tarjetas: 0, tarjetasSinFechas: 0, ...cambios })
const hechos = (d) =>
  primerosPasos(d)
    .filter((p) => p.hecho)
    .map((p) => p.id)

describe('Primeros pasos', () => {
  it('cuenta nueva: nada hecho, y sin tarjetas no pide las fechas', () => {
    expect(primerosPasos(datos()).map((p) => p.id)).toEqual(['gasto', 'sueldo', 'fijos'])
    expect(hechos(datos())).toEqual([])
  })

  it('se tildan solos con lo que carga el usuario', () => {
    expect(hechos(datos({ perfil: { ultimaCarga: { porTipo: { gasto: { categoriaId: 'x' } } } } }))).toEqual(['gasto'])
    expect(hechos(datos({ perfil: { ultimaCarga: { porTipo: { ingreso: {} } } } }))).toEqual([])
    expect(hechos(datos({ fijos: [{ tipo: 'ingreso' }] }))).toEqual(['sueldo'])
    expect(hechos(datos({ fijos: [{ tipo: 'gasto' }] }))).toEqual(['gasto', 'fijos'])
  })

  it('con tarjeta: hecho cuando todas tienen fechas', () => {
    expect(hechos(datos({ tarjetas: 2, tarjetasSinFechas: 1 }))).toEqual([])
    expect(hechos(datos({ tarjetas: 2 }))).toEqual(['tarjeta'])
  })
})
