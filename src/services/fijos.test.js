import { describe, expect, it } from 'vitest'
import {
  agendadoParecido,
  cambiosAlEditar,
  cambiosAlPausar,
  cambiosAlReanudar,
  cambiosAlTerminar,
  cargoParecido,
  cargosARegistrar,
  cargosFuturos,
  estadoDeFijo,
  fijosEnTarjeta,
  historialDeFijo,
  idDeCargo,
  promedioMensual,
  proximoCargo,
  proximoVencimiento,
  agruparSemanales,
  claveDia,
  fijoParecido,
  montosDesde,
  montoVigente,
  ocurrenciasEntre,
  pendientesDeFijos,
  planQuitarTarjeta,
  textoFrecuencia,
  validarFijo,
  vencidosDelFijo,
} from './fijos.js'

const f = (a, m, d) => new Date(a, m - 1, d)
const hoy = f(2026, 12, 18)

const fijo = (datos = {}) => ({
  id: 'luz',
  tipo: 'gasto',
  concepto: 'Luz',
  categoriaId: 'g-servicios',
  subcategoriaId: null,
  moneda: 'ARS',
  aproximado: true,
  frecuencia: 'mensual',
  desde: f(2026, 12, 10),
  hasta: null,
  montos: [{ desde: f(2026, 12, 10), monto: 45000 }],
  omitidos: [],
  ...datos,
})
const pagoDe = (id, fecha) => ({ tipo: 'gasto', estado: 'pagado', fijo: { id, fecha } })

describe('vencimientos', () => {
  it('mensual: el mismo día; el 31 cae el último día de los meses cortos', () => {
    const lista = ocurrenciasEntre(fijo({ desde: f(2027, 1, 31) }), f(2027, 1, 1), f(2027, 5, 1))
    expect(lista.map(claveDia)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30'])
  })

  it('bimestral, anual y semanal', () => {
    expect(ocurrenciasEntre(fijo({ frecuencia: 'bimestral' }), f(2026, 12, 1), f(2027, 7, 1)).map(claveDia)).toEqual([
      '2026-12-10',
      '2027-02-10',
      '2027-04-10',
      '2027-06-10',
    ])
    expect(ocurrenciasEntre(fijo({ frecuencia: 'anual' }), f(2026, 1, 1), f(2028, 1, 1)).map(claveDia)).toEqual([
      '2026-12-10',
      '2027-12-10',
    ])
    // Lunes 7/12/2026: de 7 en 7, aunque se pregunte mucho después del primero.
    expect(
      ocurrenciasEntre(fijo({ frecuencia: 'semanal', desde: f(2026, 12, 7) }), f(2027, 2, 1), f(2027, 2, 16)).map(
        claveDia,
      ),
    ).toEqual(['2027-02-01', '2027-02-08', '2027-02-15'])
  })

  it('respeta el primero y el último', () => {
    const conFin = fijo({ hasta: f(2027, 2, 10) })
    expect(ocurrenciasEntre(conFin, f(2026, 1, 1), f(2028, 1, 1)).map(claveDia)).toEqual([
      '2026-12-10',
      '2027-01-10',
      '2027-02-10',
    ])
  })
})

describe('montos', () => {
  const alquiler = fijo({
    aproximado: false,
    montos: [
      { desde: f(2026, 12, 10), monto: 350000 },
      { desde: f(2027, 3, 10), monto: 400000 },
    ],
  })

  it('vale el último que ya empezó', () => {
    expect(montoVigente(alquiler, f(2027, 2, 10))).toBe(350000)
    expect(montoVigente(alquiler, f(2027, 3, 10))).toBe(400000)
  })

  it('un cambio vale hasta el próximo que ya estaba cargado; si no cambia, null', () => {
    // Pagar tarde un vencido viejo no pisa el aumento de marzo.
    expect(montosDesde(alquiler, f(2027, 1, 10), 380000)).toEqual([
      { desde: f(2026, 12, 10), monto: 350000 },
      { desde: f(2027, 1, 10), monto: 380000 },
      { desde: f(2027, 3, 10), monto: 400000 },
    ])
    expect(montosDesde(alquiler, f(2027, 3, 10), 420000)).toEqual([
      { desde: f(2026, 12, 10), monto: 350000 },
      { desde: f(2027, 3, 10), monto: 420000 },
    ])
    expect(montosDesde(alquiler, f(2027, 1, 10), 350000)).toBeNull()
  })
})

describe('lo que falta pagar', () => {
  it('de 6 meses atrás a fin del mes que viene, sin lo pagado ni lo omitido', () => {
    const luz = fijo({ desde: f(2026, 10, 10), omitidos: ['2026-11-10'] })
    const items = pendientesDeFijos([luz], [pagoDe('luz', f(2026, 10, 10))], hoy)
    expect(items.map((i) => i.clave)).toEqual(['2026-12-10', '2027-01-10'])
    expect(items[0]).toMatchObject({ esFijo: true, tipo: 'gasto', estado: 'pendiente', monto: 45000 })
    expect(items[0].fechaVto).toEqual(f(2026, 12, 10))
  })

  it('un anual que vence más adelante igual aparece (en "Más adelante")', () => {
    const seguro = fijo({ id: 'seguro', frecuencia: 'anual', desde: f(2027, 6, 5) })
    expect(pendientesDeFijos([seguro], [], hoy).map((i) => i.clave)).toEqual(['2027-06-05'])
  })

  it('los vencidos del mismo fijo, para pagarlos o descartarlos juntos', () => {
    const items = pendientesDeFijos([fijo({ desde: f(2026, 9, 10) })], [], hoy)
    expect(vencidosDelFijo(items, 'luz', hoy).map((i) => i.clave)).toEqual([
      '2026-09-10',
      '2026-10-10',
      '2026-11-10',
      '2026-12-10',
    ])
  })
})

describe('semanales en un renglón', () => {
  it('junta los del mismo fijo y grupo, y suma', () => {
    const ingles = fijo({ id: 'ingles', frecuencia: 'semanal', desde: f(2026, 12, 21), aproximado: false })
    ingles.montos = [{ desde: f(2026, 12, 21), monto: 20000 }]
    const items = pendientesDeFijos([ingles], [], hoy)
    const grupoDe = (i) => (i.fechaVto < f(2027, 1, 1) ? 'actual' : 'siguiente')
    const filas = agruparSemanales(items, grupoDe)
    expect(filas.map((x) => [x.agrupado ?? false, x.ocurrencias?.length ?? 1, x.monto])).toEqual([
      [true, 2, 40000],
      [true, 4, 80000],
    ])
  })
})

describe('parecidos (para no duplicar)', () => {
  it('al cargar con "+": el fijo sin pagar de este mes o vencido, de la misma categoría', () => {
    const items = pendientesDeFijos([fijo()], [], hoy)
    expect(fijoParecido(items, { tipo: 'gasto', categoriaId: 'g-servicios' }, hoy)?.clave).toBe('2026-12-10')
    expect(fijoParecido(items, { tipo: 'gasto', categoriaId: 'g-casa' }, hoy)).toBeNull()
    expect(fijoParecido(items, { tipo: 'ingreso', categoriaId: 'g-servicios' }, hoy)).toBeNull()
  })

  it('al crear un fijo: lo agendado a mano en el mismo mes', () => {
    const agendado = {
      id: 'a1',
      tipo: 'gasto',
      estado: 'pendiente',
      categoriaId: 'g-servicios',
      fechaVto: f(2027, 1, 12),
    }
    const datos = { tipo: 'gasto', categoriaId: 'g-servicios', subcategoriaId: null }
    expect(agendadoParecido([agendado], datos, f(2027, 1, 10))?.id).toBe('a1')
    expect(agendadoParecido([agendado], datos, f(2027, 2, 10))).toBeNull()
  })
})

describe('textos y validación', () => {
  it('cada cuánto', () => {
    expect(textoFrecuencia({ frecuencia: 'mensual', desde: f(2027, 1, 10) })).toBe('Todos los meses, el 10')
    expect(textoFrecuencia({ frecuencia: 'bimestral', desde: f(2027, 1, 10) })).toBe('Cada 2 meses, el 10')
    expect(textoFrecuencia({ frecuencia: 'semanal', desde: f(2026, 12, 21) })).toBe('Todos los lunes')
    expect(textoFrecuencia({ frecuencia: 'anual', desde: f(2027, 3, 10) })).toBe('Todos los años, el 10/3')
  })

  it('pide lo necesario', () => {
    const ok = { tipo: 'gasto', monto: 1, moneda: 'ARS', categoriaId: 'x', frecuencia: 'mensual', desde: hoy }
    expect(validarFijo(ok)).toBeNull()
    expect(validarFijo({ ...ok, monto: 0 })).toBe('Ingresá el monto.')
    expect(validarFijo({ ...ok, frecuencia: 'quincenal' })).toBe('Elegí cada cuánto se repite.')
    expect(validarFijo({ ...ok, desde: null })).toBe('Indicá cuándo vence.')
  })
})

describe('fechas al mediodía', () => {
  it('el monto y el historial se comparan por día', () => {
    const mediodia = (a, m, d) => new Date(a, m - 1, d, 12)
    const luz = fijo({ desde: mediodia(2027, 1, 10), montos: [{ desde: mediodia(2027, 1, 10), monto: 45000 }] })
    expect(montoVigente(luz, f(2027, 1, 10))).toBe(45000)
    expect(montosDesde(luz, f(2027, 1, 10), 48000)).toEqual([{ desde: f(2027, 1, 10), monto: 48000 }])
    expect(montosDesde(luz, f(2027, 2, 10), 48000)).toEqual([
      { desde: mediodia(2027, 1, 10), monto: 45000 },
      { desde: f(2027, 2, 10), monto: 48000 },
    ])
  })
})

describe('fijos con tarjeta', () => {
  const visa = { id: 'visa', tipo: 'credito', nombre: 'Visa' }
  // Cierra el 25 y vence el 5 del mes siguiente.
  const guardados = [
    { id: 'visa-2026-11', medioPagoId: 'visa', fechaCierre: f(2026, 10, 25), fechaVto: f(2026, 11, 5) },
  ]
  const netflix = fijo({
    id: 'netflix',
    concepto: 'Netflix',
    categoriaId: 'g-ocio',
    aproximado: false,
    medioPagoId: 'visa',
    desde: f(2026, 10, 15),
    montos: [{ desde: f(2026, 10, 15), monto: 8000 }],
    creadoEn: f(2026, 12, 1),
  })

  it('no van a "A pagar"', () => {
    expect(pendientesDeFijos([netflix], [], hoy)).toEqual([])
  })

  it('registra los que ya vencieron; los de antes de crearlo en un resumen vencido, como ya pagados', () => {
    const cargos = cargosARegistrar([netflix], [visa], guardados, hoy)
    expect(cargos.map((c) => c.id)).toEqual([
      'fijo-netflix-2026-10-15',
      'fijo-netflix-2026-11-15',
      'fijo-netflix-2026-12-15',
    ])
    expect(cargos[0].datos).toMatchObject({
      tipo: 'gasto',
      estado: 'pagado',
      medioPagoId: 'visa',
      monto: 8000,
      fijo: { id: 'netflix' },
      yaPagada: true, // octubre: resumen vencido (5/11) y antes de crear el fijo
    })
    expect(cargos[2].datos.yaPagada).toBeUndefined() // diciembre: después de crearlo
  })

  it('saltea los omitidos, los ya conocidos y las tarjetas que no existen', () => {
    const conOmitido = { ...netflix, omitidos: ['2026-11-15'] }
    const conocidos = new Set([idDeCargo('netflix', f(2026, 10, 15))])
    expect(cargosARegistrar([conOmitido], [visa], guardados, hoy, conocidos).map((c) => c.id)).toEqual([
      'fijo-netflix-2026-12-15',
    ])
    expect(cargosARegistrar([netflix], [], guardados, hoy)).toEqual([])
  })

  it('los que vienen cuentan como estimados; el próximo y el parecido', () => {
    const futuros = cargosFuturos([netflix], hoy, f(2027, 2, 1))
    expect(futuros.map((c) => [c.id, c.estimado])).toEqual([['fijo-netflix-2027-01-15', true]])
    expect(proximoCargo({ ...netflix, omitidos: ['2027-01-15'] }, hoy)).toEqual(f(2027, 2, 15))
    expect(cargoParecido([netflix], { medioPagoId: 'visa', categoriaId: 'g-ocio' }, hoy)?.fecha).toEqual(
      f(2026, 12, 15),
    )
    expect(cargoParecido([netflix], { medioPagoId: 'master', categoriaId: 'g-ocio' }, hoy)).toBeNull()
  })

  it('una tarjeta archivada no recibe cargos', () => {
    expect(cargosARegistrar([netflix], [{ ...visa, archivado: true }], guardados, hoy)).toEqual([])
  })

  it('al quitar la tarjeta, sus fijos pasan a "A pagar" sin repetir lo ya cargado', () => {
    const [{ cambios }] = planQuitarTarjeta([netflix], 'visa', 'pasar', { hoy })
    expect(cambios).toEqual({ medioPagoId: null })
    const cargados = cargosARegistrar([netflix], [visa], guardados, hoy).map((c) => ({ ...c.datos, id: c.id }))
    const pendientes = pendientesDeFijos([{ ...netflix, ...cambios }], cargados, hoy)
    expect(pendientes.map((p) => p.fechaVto)).toEqual([f(2027, 1, 15)])
  })

  it('al quitar la tarjeta, sus fijos terminan antes del próximo cargo (o se borran si no se usaron)', () => {
    expect(planQuitarTarjeta([netflix], 'visa', 'terminar', { hoy })[0].cambios).toEqual({
      hasta: new Date(2027, 0, 14, 12),
    })
    expect(planQuitarTarjeta([netflix], 'visa', 'terminar', { hoy, seBorra: true })[0].cambios).toEqual({
      hasta: new Date(2027, 0, 14, 12),
      medioPagoId: null,
    })
    const nuevo = { ...netflix, desde: f(2027, 1, 5), montos: [{ desde: f(2027, 1, 5), monto: 8000 }] }
    expect(planQuitarTarjeta([nuevo], 'visa', 'terminar', { hoy })[0].borrar).toBe(true)
  })

  it('no toca los fijos de otra tarjeta ni los que ya terminaron', () => {
    const terminado = { ...netflix, hasta: f(2026, 12, 15) }
    expect(fijosEnTarjeta([terminado, { ...netflix, medioPagoId: 'master' }], 'visa', hoy)).toEqual([])
  })
})

describe('administrar fijos (Ajustes)', () => {
  const visa = { id: 'visa', tipo: 'credito', archivado: false }
  const dic = (d) => new Date(2026, 11, d, 12)
  // Luz: vence los 10, ya se pagó el de diciembre.
  const luz = fijo({ aproximado: false, desde: dic(10), montos: [{ desde: dic(10), monto: 45000 }] })
  const pagado = [pagoDe('luz', f(2026, 12, 10))]
  const proximo = f(2027, 1, 10)
  const nuevo = (datos = {}) => ({
    concepto: 'Luz',
    categoriaId: 'g-servicios',
    subcategoriaId: null,
    monto: 45000,
    aproximado: false,
    frecuencia: 'mensual',
    fecha: proximo,
    medioPagoId: null,
    ...datos,
  })
  const editar = (datos, extra = {}) => cambiosAlEditar(luz, nuevo(datos), { proximo, hoy, ...extra })
  const fechas = (ficha, dia = hoy, movs = pagado) => pendientesDeFijos([ficha], movs, dia).map((p) => p.clave)

  it('el próximo: sin los pagados ni los omitidos', () => {
    expect(proximoVencimiento(luz, pagado, f(2026, 12, 10))).toEqual(proximo)
    expect(proximoVencimiento({ ...luz, omitidos: ['2027-01-10'] }, pagado, hoy)).toEqual(f(2027, 2, 10))
    expect(proximoVencimiento({ ...luz, hasta: dic(31) }, pagado, hoy)).toBeNull()
  })

  it('pausar: lo vencido sigue, lo de mañana en adelante no', () => {
    const pausado = { ...luz, ...cambiosAlPausar(hoy) }
    expect(estadoDeFijo(pausado, hoy)).toBe('pausado')
    expect(fechas(pausado, hoy, [])).toEqual(['2026-12-10'])
    expect(cargosFuturos([{ ...pausado, medioPagoId: 'visa' }], hoy, f(2027, 3, 1))).toEqual([])
  })

  it('reanudar: no reclama lo que habría vencido en la pausa', () => {
    const pausado = { ...luz, ...cambiosAlPausar(hoy) }
    const dia = f(2027, 3, 5)
    const vuelto = { ...pausado, ...cambiosAlReanudar(pausado, [visa], dia) }
    expect(estadoDeFijo(vuelto, dia)).toBe('activo')
    expect(fechas(vuelto, dia)).toEqual(['2027-03-10', '2027-04-10'])
    expect(
      cargosARegistrar(
        [{ ...vuelto, medioPagoId: 'visa', omitidos: ['2026-12-10', ...vuelto.omitidos] }],
        [visa],
        [],
        dia,
      ),
    ).toEqual([])
  })

  it('reanudar uno terminado; si su tarjeta ya no está, pasa a "A pagar"', () => {
    const terminado = { ...luz, medioPagoId: 'visa', hasta: dic(31) }
    const dia = f(2027, 2, 20)
    expect(estadoDeFijo(terminado, dia)).toBe('terminado')
    const cambios = cambiosAlReanudar(terminado, [{ ...visa, archivado: true }], dia)
    expect(cambios).toMatchObject({ hasta: null, medioPagoId: null, omitidos: ['2027-01-10', '2027-02-10'] })
    expect(fechas({ ...terminado, ...cambios }, dia)).toEqual(['2027-03-10'])
  })

  it('cambiar el monto vale desde el próximo', () => {
    const editado = { ...luz, ...editar({ monto: 60000 }).cambios }
    expect(montoVigente(editado, f(2026, 12, 10))).toBe(45000)
    expect(montoVigente(editado, proximo)).toBe(60000)
  })

  it('cambiar el día o la frecuencia: el calendario arranca en la fecha nueva, sin deudas viejas', () => {
    const editado = { ...luz, ...editar({ fecha: f(2027, 1, 20), frecuencia: 'bimestral' }).cambios }
    expect(fechas(editado)).toEqual(['2027-01-20'])
    expect(proximoVencimiento(editado, [], f(2027, 1, 21))).toEqual(f(2027, 3, 20))
    // Terminarlo desde el primero del calendario nuevo no borra la ficha: tiene historia.
    const cambios = cambiosAlTerminar(editado, f(2027, 1, 20))
    expect(cambios).not.toBeNull()
    expect(fechas({ ...editado, ...cambios })).toEqual([])
  })

  it('con vencidos sin pagar no deja cambiar la fecha ni pasarlo a tarjeta, pero sí el monto', () => {
    expect(editar({ fecha: f(2027, 1, 20) }, { vencidos: 1 }).error).toMatch(/Resolvelo en la Agenda/)
    expect(editar({ medioPagoId: 'visa' }, { vencidos: 2 }).error).toMatch(/2 vencimientos/)
    expect(editar({ monto: 1 }, { vencidos: 1 }).error).toBeUndefined()
    expect(editar({ fecha: f(2026, 12, 1) }).error).toMatch(/hoy o más adelante/)
  })

  it('pasarlo a tarjeta no vuelve a cargar lo que ya se pagó de otra forma', () => {
    const editado = { ...luz, ...editar({ medioPagoId: 'visa' }).cambios }
    expect(cargosARegistrar([editado], [visa], [], hoy)).toEqual([])
    expect(cargosARegistrar([editado], [visa], [], proximo).map((c) => c.id)).toEqual(['fijo-luz-2027-01-10'])
  })

  it('uno que todavía no empezó: cambiar la fecha no deja historia, y terminarlo lo borra', () => {
    const futuro = {
      ...luz,
      desde: new Date(2027, 0, 10, 12),
      montos: [{ desde: new Date(2027, 0, 10, 12), monto: 1 }],
    }
    const { cambios } = cambiosAlEditar(futuro, nuevo({ fecha: f(2027, 2, 5) }), { proximo, hoy })
    expect(cambios.montos).toHaveLength(1)
    expect(cambiosAlTerminar({ ...futuro, ...cambios }, f(2027, 2, 5))).toBeNull()
  })

  it('al quitar la tarjeta también se decide sobre los pausados', () => {
    const pausado = { ...luz, medioPagoId: 'visa', ...cambiosAlPausar(hoy) }
    expect(planQuitarTarjeta([pausado], 'visa', 'pasar', { hoy })).toHaveLength(1)
  })

  it('historial: del más nuevo al más viejo, con cuánto cambió', () => {
    const pago = (fecha, monto) => ({ ...pagoDe('luz', fecha), monto })
    const h = historialDeFijo([pago(f(2027, 1, 10), 150), pago(f(2026, 12, 10), 100)])
    expect(h.map((x) => [x.mov.monto, x.cambio])).toEqual([
      [150, 0.5],
      [100, null],
    ])
  })

  it('promedio por mes: junta las frecuencias', () => {
    const anual = fijo({ frecuencia: 'anual', montos: [{ desde: dic(10), monto: 120000 }] })
    expect(promedioMensual([luz, anual], 'ARS', hoy)).toBe(55000)
    expect(promedioMensual([luz], 'USD', hoy)).toBe(0)
  })
})
