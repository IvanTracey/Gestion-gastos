import { describe, expect, it } from 'vitest'
import { gruposDeFijos, seccionesDeFijos, pasosParaArrancar } from './guia.js'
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

describe('Lo que se repite', () => {
  const categorias = CATEGORIAS_SUGERIDAS.map(({ id, datos }) => ({ id, ...datos }))
  const grupo = (id, fijos = [], cats = categorias) => gruposDeFijos(cats, fijos).find((g) => g.categoria.id === id)

  it('ofrece todas las subcategorías elegidas, con lo más probable ya puesto', () => {
    expect(grupo('g-servicios').opciones.map((o) => o.nombre)).toEqual([
      ...['Luz', 'Gas', 'Agua', 'Internet', 'Celular', 'Suscripciones'],
    ])
    const [alquiler, , impuestos] = grupo('g-casa').opciones
    expect(alquiler).toMatchObject({ aproximado: false, frecuencia: 'mensual', subcategoriaId: 's-casa-alquiler' })
    expect(impuestos).toMatchObject({ aproximado: true, frecuencia: 'bimestral' })
  })

  it('no ofrece las archivadas ni "Otros"', () => {
    const casa = categorias.find((c) => c.id === 'g-casa')
    const subcategorias = casa.subcategorias.map((s) => ({ ...s, archivada: s.nombre !== 'Alquiler' }))
    expect(grupo('g-casa', [], [{ ...casa, subcategorias }]).opciones).toHaveLength(1)
    expect(grupo('g-otros')).toBeUndefined()
  })

  it('primero los ingresos; sin subcategorías, se ofrece la categoría', () => {
    expect(gruposDeFijos(categorias, [])[0].opciones.map((o) => o.nombre)).toEqual(['Sueldo'])
    expect(grupo('g-super').opciones[0]).toMatchObject({ nombre: 'Supermercado', subcategoriaId: null })
  })

  it('lo cargado queda en su opción; con otro nombre, se suma y la opción sigue libre', () => {
    const alquiler = { id: 'a', categoriaId: 'g-casa', concepto: 'alquiler ' }
    expect(grupo('g-casa', [alquiler]).opciones[0].fijo).toBe(alquiler)
    const netflix = { id: 'n', categoriaId: 'g-servicios', concepto: 'Netflix' }
    const { opciones } = grupo('g-servicios', [netflix])
    expect(opciones.at(-1)).toMatchObject({ nombre: 'Netflix', fijo: netflix })
    expect(opciones.find((o) => o.nombre === 'Suscripciones').fijo).toBeNull()
  })
})

describe('"Ver más" en los fijos', () => {
  const categorias = CATEGORIAS_SUGERIDAS.map(({ id, datos }) => ({ id, ...datos }))
  const { principales, resto } = seccionesDeFijos(categorias, [])
  const nombres = (lista, id) => lista.find((g) => g.categoria.id === id)?.opciones.map((o) => o.nombre)

  it('lo que no suele ser fijo va aparte, aunque la categoría quede partida', () => {
    expect(nombres(principales, 'g-auto')).toEqual(['Patente', 'Seguro', 'Cochera'])
    expect(nombres(resto, 'g-auto')).toEqual(['Arreglos', 'Combustible', 'Peajes', 'Estacionamiento'])
    expect(nombres(principales, 'g-salidas')).toBeUndefined()
  })

  it('no se pierde ninguna y "+ Otro" está una vez por categoría', () => {
    const cuantas = (lista) => lista.reduce((n, g) => n + g.opciones.length, 0)
    expect(cuantas(principales) + cuantas(resto)).toBe(cuantas(gruposDeFijos(categorias, [])))
    const conOtro = [...principales, ...resto].filter((g) => g.otro).map((g) => g.categoria.id)
    expect(new Set(conOtro).size).toBe(conOtro.length)
    expect(conOtro).toHaveLength(gruposDeFijos(categorias, []).length)
  })
})
