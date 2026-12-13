import { describe, expect, it } from 'vitest'
import {
  buscarPorNombre,
  colorSiguiente,
  COLORES,
  faltanFechas,
  marcadasIniciales,
  planSugeridas,
  planMediosIniciales,
  textoAlQuitar,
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

describe('categorías sugeridas', () => {
  const sug = (id, nombre, tipo = 'gasto', protegida = false) => ({ id, datos: { nombre, tipo, protegida } })
  const sugeridas = [
    sug('g-super', 'Supermercado'),
    sug('g-casa', 'Casa'),
    sug('g-viajes', 'Viajes'),
    sug('g-otros', 'Otros', 'gasto', true),
  ]
  const cat = (id, nombre, extra = {}) => ({ id, nombre, tipo: 'gasto', archivada: false, protegida: false, ...extra })

  it('en una cuenta nueva (solo "Otros") van todas marcadas', () => {
    const marcadas = marcadasIniciales(sugeridas, [cat('g-otros', 'Otros', { protegida: true })])
    expect([...marcadas]).toEqual(['g-super', 'g-casa', 'g-viajes'])
  })

  it('en una cuenta con categorías, se marcan las que ya tiene activas', () => {
    const actuales = [cat('g-super', 'Supermercado'), cat('g-casa', 'Casa', { archivada: true }), cat('mia', 'viajes')]
    expect([...marcadasIniciales(sugeridas, actuales)]).toEqual(['g-super', 'g-viajes'])
  })

  it('el plan crea, reactiva y quita solo lo necesario', () => {
    const actuales = [
      cat('g-super', 'Supermercado'),
      cat('g-casa', 'Casa', { archivada: true }),
      cat('g-otros', 'Otros', { protegida: true }),
      cat('mia', 'Fútbol'),
    ]
    const plan = planSugeridas(sugeridas, actuales, new Set(['g-casa', 'g-viajes']))
    expect(plan.crear.map((s) => s.id)).toEqual(['g-viajes'])
    expect(plan.reactivar.map((c) => c.id)).toEqual(['g-casa'])
    expect(plan.quitar.map((c) => c.id)).toEqual(['g-super']) // "Fútbol" (creada a mano) y "Otros" no se tocan
  })

  it('si el usuario creó a mano una con el mismo nombre, no se duplica', () => {
    const plan = planSugeridas(sugeridas, [cat('mia', 'VIAJES')], new Set(['g-viajes']))
    expect(plan.crear).toEqual([])
  })
})

describe('textoAlQuitar', () => {
  it('explica si se borra o se archiva', () => {
    expect(textoAlQuitar(0)).toBe('Nunca la usaste: la categoría se borra.')
    expect(textoAlQuitar(12)).toContain('Tiene 12 movimientos')
    expect(textoAlQuitar(12)).toContain('"Archivadas"')
    expect(textoAlQuitar(1)).toContain('Tiene 1 movimiento:')
    expect(textoAlQuitar(0, { nombre: 'el medio de pago', femenino: false })).toBe(
      'Nunca lo usaste: el medio de pago se borra.',
    )
  })
})

describe('planMediosIniciales', () => {
  const items = [
    { id: 'efectivo', nombre: 'Efectivo', tipo: 'efectivo', marcado: true },
    { id: 'm-dinero-mp', nombre: '  Dinero   MP ', tipo: 'cuenta', marcado: true },
    { id: 'm-visa-mp', nombre: 'Visa MP', tipo: 'credito', marcado: false },
  ]

  it('crea solo los marcados, con el nombre limpio', () => {
    const plan = planMediosIniciales(items)
    expect(plan.crear.map((m) => m.nombre)).toEqual(['Efectivo', 'Dinero MP'])
    expect(plan.quitarEfectivo).toBe(false)
  })

  it('desmarcar Efectivo lo quita', () => {
    expect(planMediosIniciales([{ ...items[0], marcado: false }]).quitarEfectivo).toBe(true)
  })

  it('no acepta nombres repetidos ni vacíos', () => {
    expect(() =>
      planMediosIniciales([...items, { id: null, nombre: 'dinero mp', tipo: 'cuenta', marcado: true }]),
    ).toThrow('dos veces')
    expect(() => planMediosIniciales([{ id: null, nombre: '  ', tipo: 'cuenta', marcado: true }])).toThrow('sin nombre')
  })
})
