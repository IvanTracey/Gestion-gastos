import { describe, expect, it } from 'vitest'
import { gruposDeFijos, pasosParaArrancar } from './guia.js'
import { CATEGORIAS_SUGERIDAS } from './sugeridos.js'

describe('Poné la app al día', () => {
  const pasos = (perfil = {}, tarjetas = 0) => pasosParaArrancar({ perfil: { cargoSaldo: false, ...perfil }, tarjetas })

  it('el saldo va último; las tarjetas, solo si tiene', () => {
    expect(pasos().map((p) => p.id)).toEqual(['fijos', 'saldo'])
    expect(pasos({}, 2).map((p) => p.id)).toEqual(['tarjetas', 'fijos', 'saldo'])
  })

  it('se tildan cuando el usuario dice "Listo", y el saldo al cargarlo', () => {
    const hechos = pasos({ pasosListos: ['fijos'], cargoSaldo: true }, 1).filter((p) => p.hecho)
    expect(hechos.map((p) => p.id)).toEqual(['fijos', 'saldo'])
  })
})

describe('Fijos sugeridos', () => {
  const categorias = CATEGORIAS_SUGERIDAS.map(({ id, datos }) => ({ id, ...datos }))

  it('salen de las categorías que eligió', () => {
    const dos = categorias.filter((c) => ['g-casa', 'i-sueldo', 'g-super'].includes(c.id))
    expect(gruposDeFijos(dos, []).map((g) => g.categoria.nombre)).toEqual(['Sueldo', 'Casa'])
  })

  it('usan la subcategoría que coincide', () => {
    const servicios = gruposDeFijos(categorias, []).find((g) => g.categoria.id === 'g-servicios')
    expect(servicios.sugeridos.map((s) => s.subcategoriaId)).toEqual([
      's-servicios-agua',
      's-servicios-luz',
      's-servicios-gas',
      's-servicios-celular',
      's-servicios-internet',
      's-servicios-suscripciones',
    ])
  })

  it('marca los que ya están cargados', () => {
    const casa = gruposDeFijos(categorias, [{ categoriaId: 'g-casa', concepto: 'alquiler ' }]).find(
      (g) => g.categoria.id === 'g-casa',
    )
    expect(casa.sugeridos.map((s) => s.cargado)).toEqual([true, false, false])
  })
})
