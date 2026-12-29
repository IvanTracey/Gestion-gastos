import { describe, expect, it } from 'vitest'
import { formatearMoneda } from './formato.js'
import {
  describir,
  montoConSigno,
  resumenPorCategoria,
  textoEstado,
  totalTexto,
  cuentaVencimientos,
  textoVence,
} from './presentacion.js'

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
    expect(montoConSigno(mov({ tipo: 'ingreso', monto: 1500 }))).toBe('+$ 1.500')
    expect(montoConSigno(mov({}))).toBe('−$ 100')
    expect(montoConSigno(mov({ tipo: 'ajuste', monto: -50 }))).toBe('−$ 50')
  })
})

describe('textoEstado', () => {
  const hoy = new Date(2026, 11, 11, 15)
  const ayer = new Date(2026, 11, 10, 12)
  const manana = new Date(2026, 11, 12, 12)

  it('un gasto se paga y un ingreso se cobra', () => {
    expect(textoEstado(mov({ estado: 'pagado' }), hoy)).toBe('Pagado')
    expect(textoEstado(mov({ tipo: 'ingreso', estado: 'pagado' }), hoy)).toBe('Cobrado')
  })

  it('pendientes: a tiempo o pasados de fecha', () => {
    expect(textoEstado(mov({ estado: 'pendiente', fechaVto: manana }), hoy)).toBe('Pendiente')
    expect(textoEstado(mov({ estado: 'pendiente', fechaVto: ayer }), hoy)).toBe('Vencido')
    expect(textoEstado(mov({ tipo: 'ingreso', estado: 'pendiente', fechaVto: manana }), hoy)).toBe('Por cobrar')
    expect(textoEstado(mov({ tipo: 'ingreso', estado: 'pendiente', fechaVto: ayer }), hoy)).toBe('Atrasado')
  })

  it('vence hoy todavía no está vencido', () => {
    expect(textoEstado(mov({ estado: 'pendiente', fechaVto: new Date(2026, 11, 11, 12) }), hoy)).toBe('Pendiente')
  })

  it('un ajuste no tiene estado', () => {
    expect(textoEstado(mov({ tipo: 'ajuste', estado: 'pagado' }), hoy)).toBeNull()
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

describe('totalTexto (subtotales de la Agenda)', () => {
  const sumar = (movs, moneda) => movs.filter((m) => m.moneda === moneda).reduce((s, m) => s + m.monto, 0)
  it('solo pesos: no muestra dólares en cero', () => {
    expect(totalTexto([{ moneda: 'ARS', monto: 45000 }], sumar)).toBe(formatearMoneda(45000, 'ARS'))
  })
  it('pesos y dólares, separados por un punto', () => {
    const movs = [
      { moneda: 'ARS', monto: 45000 },
      { moneda: 'USD', monto: 20 },
    ]
    expect(totalTexto(movs, sumar)).toBe(`${formatearMoneda(45000, 'ARS')} · ${formatearMoneda(20, 'USD')}`)
  })
})

describe('descuentos en "En qué gastaste" (PR #18)', () => {
  const cats = { super: { nombre: 'Supermercado', color: '#0a0' }, ropa: { nombre: 'Ropa', color: '#00a' } }
  const pagado = (datos) => ({ moneda: 'ARS', estado: 'pagado', ...datos })

  it('el descuento con categoría baja esa categoría; el que no tiene va al final, sin porcentaje', () => {
    const movs = [
      pagado({ tipo: 'gasto', monto: 20000, categoriaId: 'super' }),
      pagado({ tipo: 'gasto', monto: 10000, categoriaId: 'ropa' }),
      pagado({ tipo: 'descuento', monto: 5000, categoriaId: 'super' }),
      pagado({ tipo: 'descuento', monto: 1000, categoriaId: null }),
    ]
    expect(resumenPorCategoria(movs, 'ARS', cats).map((c) => [c.nombre, c.monto, c.porcentaje])).toEqual([
      ['Supermercado', 15000, 60],
      ['Ropa', 10000, 40],
      ['Descuentos y reintegros', -1000, null],
    ])
  })

  it('se muestran como algo que suma, con su concepto', () => {
    const d = pagado({ tipo: 'descuento', monto: 3000, concepto: 'Promo super', categoriaId: null })
    expect(montoConSigno(d).startsWith('+')).toBe(true)
    expect(describir(d, cats, {}).titulo).toBe('Promo super')
    expect(describir({ ...d, concepto: '' }, cats, {}).titulo).toBe('Descuento o reintegro')
    expect(textoEstado(d)).toBe(null)
  })
})

describe('textoVence', () => {
  it('dice cuánto falta, en días', () => {
    const hoy = new Date(2026, 11, 29, 9)
    const texto = (dia) => textoVence(new Date(2026, 11, dia, 12), hoy)
    expect([10, 28, 29, 30, 32].map(texto)).toEqual([
      '! Venció el 10/12',
      '! Venció ayer',
      'Vence hoy',
      'Vence mañana',
      'Vence en 3 días · 1/1',
    ])
  })
})

it('cuentaVencimientos: solo lo que hay', () => {
  expect(cuentaVencimientos(1, 4)).toBe('! 1 vencido · 4 por vencer')
  expect(cuentaVencimientos(2, 0)).toBe('! 2 vencidos')
  expect(cuentaVencimientos(0, 1)).toBe('1 por vencer')
})
