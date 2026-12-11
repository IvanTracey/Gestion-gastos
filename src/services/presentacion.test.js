import { describe, expect, it } from 'vitest'
import { describir, montoConSigno, resumenPorCategoria } from './presentacion.js'

const categorias = {
  serv: { id: 'serv', nombre: 'Servicios', color: '#fff', subcategorias: [{ id: 'luz', nombre: 'Luz' }] },
}
const medios = { mp: { id: 'mp', nombre: 'Mercado Pago', tipo: 'cuenta' } }
const mov = (datos) => ({ tipo: 'gasto', monto: 100, moneda: 'ARS', categoriaId: 'serv', medioPagoId: 'mp', ...datos })

describe('describir', () => {
  it('usa el concepto como título y muestra el resto abajo', () => {
    const d = describir(mov({ concepto: 'Edenor', subcategoriaId: 'luz' }), categorias, medios)
    expect(d.titulo).toBe('Edenor')
    expect(d.detalle).toBe('Servicios · Luz · Mercado Pago')
  })

  it('sin concepto, el título es la subcategoría (o la categoría)', () => {
    expect(describir(mov({ subcategoriaId: 'luz' }), categorias, medios)).toMatchObject({
      titulo: 'Luz',
      detalle: 'Servicios · Mercado Pago',
    })
    expect(describir(mov({}), categorias, medios)).toMatchObject({ titulo: 'Servicios', detalle: 'Mercado Pago' })
  })

  it('no se rompe si la categoría ya no existe', () => {
    expect(describir(mov({ categoriaId: 'borrada' }), categorias, medios).titulo).toBe('Sin categoría')
  })
})

describe('montoConSigno', () => {
  it('los ingresos suman y los gastos restan', () => {
    expect(montoConSigno(mov({ tipo: 'ingreso', monto: 1500 }))).toBe('+$ 1.500,00')
    expect(montoConSigno(mov({}))).toBe('−$ 100,00')
    expect(montoConSigno(mov({ tipo: 'ajuste', monto: -50 }))).toBe('−$ 50,00')
  })
})

describe('resumenPorCategoria', () => {
  it('ordena de mayor a menor, con porcentaje, y no se rompe con categorías borradas', () => {
    const movs = [
      mov({ monto: 100, estado: 'pagado' }),
      mov({ monto: 200, estado: 'pagado' }),
      mov({ monto: 100, estado: 'pagado', categoriaId: 'borrada' }),
      mov({ monto: 999, estado: 'pendiente' }),
    ]
    expect(resumenPorCategoria(movs, 'ARS', categorias)).toEqual([
      { id: 'serv', nombre: 'Servicios', color: '#fff', monto: 300, porcentaje: 75 },
      { id: 'borrada', nombre: 'Sin categoría', color: undefined, monto: 100, porcentaje: 25 },
    ])
  })
})
