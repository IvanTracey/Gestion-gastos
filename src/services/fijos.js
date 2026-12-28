// Gastos e ingresos fijos (alquiler, luz, el sueldo…). Funciones puras (sin Firebase).
//
// Cómo funcionan (decidido con Ivan el 18 dic, "opción B"): se guarda UNA FICHA
// por fijo (`fijos/{id}`) y los de cada mes NO SE GUARDAN: se calculan a partir
// de la ficha, igual que los resúmenes de las tarjetas. Así:
//   - un aumento se carga una vez y vale para todos los meses que vienen;
//   - no hay duplicados aunque se abra la app en dos dispositivos;
//   - "este mes no" se anota en la ficha y no vuelve a aparecer.
// Recién al pagarlo (o cobrarlo) se guarda un movimiento real, con
// `fijo: { id, fecha }`: qué fijo y qué vencimiento cubre. Si se borra ese
// movimiento, el vencimiento vuelve a aparecer como pendiente.
//
// La ficha:
//   tipo ('gasto' | 'ingreso'), concepto, categoriaId, subcategoriaId, moneda,
//   aproximado (el monto varía: luz, gas), frecuencia, desde (primer vencimiento),
//   hasta (último vencimiento posible, o null), montos ([{ desde, monto }]: el
//   historial; vale el último que empezó), omitidos (['2027-01-10', …]: "este mes no"),
//   medioPagoId (opcional, solo gastos): una tarjeta de crédito. Ver "Fijos con tarjeta".

import { mismoDiaMeses, resumenVencidoDeCompra } from './tarjetas.js'
import { inicioDeMes, sumarMeses } from './formato.js'

// En orden creciente. La elegida por defecto en el formulario es Mensual.
export const FRECUENCIAS = [
  { valor: 'semanal', texto: 'Semanal', dias: 7 },
  { valor: 'mensual', texto: 'Mensual', meses: 1 },
  { valor: 'bimestral', texto: 'Bimestral', meses: 2 },
  { valor: 'trimestral', texto: 'Trimestral', meses: 3 },
  { valor: 'cuatrimestral', texto: 'Cuatrimestral', meses: 4 },
  { valor: 'semestral', texto: 'Semestral', meses: 6 },
  { valor: 'anual', texto: 'Anual', meses: 12 },
]
const PORFRECUENCIA = Object.fromEntries(FRECUENCIAS.map((f) => [f.valor, f]))
export const VALORES_FRECUENCIA = FRECUENCIAS.map((f) => f.valor)

// Hasta cuántos meses para atrás se buscan vencimientos sin pagar (como los
// resúmenes, que miran 5): lo más viejo deja de aparecer.
export const MESES_ATRAS = 6

const DIA_MS = 86400000

// "2027-01-10": la clave de un vencimiento (día del calendario local).
export function claveDia(f) {
  return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`
}

const soloDia = (f) => new Date(f.getFullYear(), f.getMonth(), f.getDate())

// El vencimiento número k (0 = el primero). Los mensuales repiten el día del
// primero (el 31 cae el último día de los meses cortos, sin arrastrarlo); los
// semanales van de 7 en 7 días.
export function fechaDeOcurrencia(fijo, k) {
  const base = soloDia(fijo.desde)
  const f = PORFRECUENCIA[fijo.frecuencia]
  if (f.dias) return new Date(base.getFullYear(), base.getMonth(), base.getDate() + k * f.dias)
  return mismoDiaMeses(base, k * f.meses)
}

// Vencimientos entre `desde` (incluido) y `hasta` (excluido), respetando el
// primero y el último del fijo.
export function ocurrenciasEntre(fijo, desde, hasta) {
  const fin = fijo.hasta ? Math.min(hasta.getTime(), soloDia(fijo.hasta).getTime() + 1) : hasta.getTime()
  const lista = []
  // Los semanales arrancan cerca de `desde` (sin recorrer años de semanas).
  const f = PORFRECUENCIA[fijo.frecuencia]
  let k = f?.dias ? Math.max(0, Math.floor((desde - soloDia(fijo.desde)) / (f.dias * DIA_MS)) - 1) : 0
  for (; ; k++) {
    const fecha = fechaDeOcurrencia(fijo, k)
    if (fecha.getTime() >= fin) break
    if (fecha >= desde) lista.push(fecha)
    if (k > 5000) break // red de seguridad
  }
  return lista
}

// El primer vencimiento desde `desde` (incluido), o null si el fijo ya terminó.
export function proximaOcurrencia(fijo, desde) {
  const [f] = ocurrenciasEntre(fijo, desde, mismoDiaMeses(soloDia(desde), 13))
  return f ?? null
}

// El monto que vale para un vencimiento: el último del historial que ya había empezado.
// (Se compara por día: las fechas se guardan al mediodía, como en el resto de la app.)
export function montoVigente(fijo, fecha) {
  let vigente = fijo.montos[0]
  for (const m of fijo.montos) if (soloDia(m.desde) <= soloDia(fecha)) vigente = m
  return vigente.monto
}

// Historial nuevo con `monto` desde `fecha` hasta el próximo cambio que ya
// estaba cargado (ese se conserva). null si no cambia nada.
// Por qué se conservan los posteriores: si se paga tarde un vencido viejo (la
// luz de octubre, en diciembre), no tiene que pisar lo pagado en noviembre,
// que es lo último y lo que se sugiere la próxima vez.
export function montosDesde(fijo, fecha, monto) {
  if (montoVigente(fijo, fecha) === monto) return null
  const dia = soloDia(fecha).getTime()
  const antes = fijo.montos.filter((m) => soloDia(m.desde).getTime() < dia)
  const despues = fijo.montos.filter((m) => soloDia(m.desde).getTime() > dia)
  return [...antes, { desde: fecha, monto }, ...despues]
}

// Qué vencimientos ya están cubiertos por un movimiento (pagado o agendado aparte).
function cubiertos(movimientos) {
  const set = new Set()
  for (const m of movimientos) if (m.fijo) set.add(`${m.fijo.id}|${claveDia(m.fijo.fecha)}`)
  return set
}

// Los vencimientos que faltan pagar (o cobrar), con la misma forma que un
// pendiente de la Agenda: así entran en A pagar, A cobrar, el libre y la proyección.
//   - de `MESES_ATRAS` meses atrás hasta fin del mes que viene;
//   - si en ese rango no hay ninguno de hoy en adelante (un anual), se agrega
//     el próximo, para que se vea en "Más adelante".
// `movimientos`: los que tienen `fijo` (ver escucharMovimientosDeFijos).
export function pendientesDeFijos(fijos, movimientos, hoy = new Date()) {
  const desde = sumarMeses(inicioDeMes(hoy), -MESES_ATRAS)
  const hasta = sumarMeses(inicioDeMes(hoy), 2)
  const hechos = cubiertos(movimientos)
  const items = []
  for (const fijo of fijos) {
    // Los de tarjeta no van a "A pagar": se registran solos y entran en el resumen.
    if (conTarjeta(fijo)) continue
    const fechas = ocurrenciasEntre(fijo, desde, hasta)
    if (!fechas.some((f) => f >= soloDia(hoy))) {
      const proxima = proximaOcurrencia(fijo, hasta)
      if (proxima) fechas.push(proxima)
    }
    for (const fecha of fechas) {
      const clave = claveDia(fecha)
      if (fijo.omitidos.includes(clave) || hechos.has(`${fijo.id}|${clave}`)) continue
      items.push({
        id: `fijo-${fijo.id}-${clave}`,
        esFijo: true,
        fijo,
        clave,
        tipo: fijo.tipo,
        moneda: fijo.moneda,
        monto: montoVigente(fijo, fecha),
        estado: 'pendiente',
        fecha,
        fechaVto: fecha,
        concepto: fijo.concepto,
        categoriaId: fijo.categoriaId,
        subcategoriaId: fijo.subcategoriaId,
      })
    }
  }
  return items.sort((a, b) => a.fechaVto - b.fechaVto)
}

// Los otros vencidos del mismo fijo (para "Pagar también los otros vencidos" y
// "Ninguno corresponde"), del más viejo al más nuevo.
export function vencidosDelFijo(items, fijoId, hoy = new Date()) {
  return items.filter((i) => i.esFijo && i.fijo.id === fijoId && i.fechaVto < soloDia(hoy))
}

// Para la lista de la Agenda: los semanales de un mismo fijo, en un mismo grupo
// (vencidos, este mes, el que viene…), van en un solo renglón: "Inglés · 4 veces".
// `grupoDe(item)` dice el grupo. Lo demás queda igual.
export function agruparSemanales(items, grupoDe) {
  const resultado = []
  const juntos = new Map()
  for (const item of items) {
    if (!item.esFijo || item.fijo.frecuencia !== 'semanal') {
      resultado.push(item)
      continue
    }
    const clave = `${item.fijo.id}|${grupoDe(item)}`
    const grupo = juntos.get(clave)
    if (grupo) {
      grupo.ocurrencias.push(item)
      grupo.monto = Math.round((grupo.monto + item.monto) * 100) / 100
    } else {
      const nuevo = { ...item, id: `${item.id}-grupo`, agrupado: true, ocurrencias: [item] }
      juntos.set(clave, nuevo)
      resultado.push(nuevo)
    }
  }
  // Un grupo de uno solo vuelve a ser un renglón común.
  return resultado.map((i) => (i.agrupado && i.ocurrencias.length === 1 ? i.ocurrencias[0] : i))
}

// ¿Lo que se está cargando con "+" es el pago de un fijo? Un vencimiento sin
// pagar, ya vencido o de este mes, del mismo tipo y categoría (y subcategoría,
// si el fijo tiene). El más viejo primero.
export function fijoParecido(items, { tipo, categoriaId, subcategoriaId }, hoy = new Date()) {
  if (!categoriaId) return null
  const finDeMes = sumarMeses(inicioDeMes(hoy), 1)
  return (
    items.find(
      (i) =>
        i.esFijo &&
        i.tipo === tipo &&
        i.categoriaId === categoriaId &&
        (!i.subcategoriaId || i.subcategoriaId === subcategoriaId) &&
        i.fechaVto < finDeMes,
    ) ?? null
  )
}

// Al crear un fijo: ¿ya hay algo agendado igual en el mes de su primer
// vencimiento? (por ejemplo, "Luz" para el 10/1, cargado antes a mano).
export function agendadoParecido(pendientes, { tipo, categoriaId, subcategoriaId }, fecha) {
  if (!categoriaId || !fecha) return null
  return (
    pendientes.find(
      (p) =>
        !p.esFijo &&
        !p.esResumen &&
        !p.fijo &&
        p.estado === 'pendiente' &&
        p.tipo === tipo &&
        p.categoriaId === categoriaId &&
        (!subcategoriaId || !p.subcategoriaId || p.subcategoriaId === subcategoriaId) &&
        p.fechaVto.getFullYear() === fecha.getFullYear() &&
        p.fechaVto.getMonth() === fecha.getMonth(),
    ) ?? null
  )
}

const DIAS_SEMANA = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados']

// "Todos los meses, el 10" · "Cada 2 meses, el 10" · "Todos los lunes" · "Todos los años, el 10/3".
export function textoFrecuencia({ frecuencia, desde }) {
  const dia = desde.getDate()
  switch (frecuencia) {
    case 'semanal':
      return `Todos los ${DIAS_SEMANA[desde.getDay()]}`
    case 'mensual':
      return `Todos los meses, el ${dia}`
    case 'anual':
      return `Todos los años, el ${dia}/${desde.getMonth() + 1}`
    default:
      return `Cada ${PORFRECUENCIA[frecuencia].meses} meses, el ${dia}`
  }
}

// Revisa una ficha antes de guardarla.
export function validarFijo({ tipo, monto, moneda, categoriaId, frecuencia, desde }) {
  if (!['gasto', 'ingreso'].includes(tipo)) return 'Tipo inválido.'
  if (!(monto > 0)) return 'Ingresá el monto.'
  if (!['ARS', 'USD'].includes(moneda)) return 'Moneda inválida.'
  if (!categoriaId) return 'Elegí una categoría.'
  if (!PORFRECUENCIA[frecuencia]) return 'Elegí cada cuánto se repite.'
  if (!(desde instanceof Date) || Number.isNaN(desde.getTime()))
    return tipo === 'gasto' ? 'Indicá cuándo vence.' : 'Indicá cuándo lo cobrás.'
  return null
}

// ---------------------------------------------------------------------------
// Fijos con tarjeta de crédito (PR 2 de los fijos)
// ---------------------------------------------------------------------------
// Un fijo con `medioPagoId` (Netflix en la Visa, la luz adherida a la tarjeta)
// no va a "A pagar": EL DÍA QUE VENCE se registra solo como una compra con esa
// tarjeta y entra en su resumen, como si el usuario la hubiera cargado.
//   - Cada cargo tiene un id fijo ("fijo-{id}-2027-01-15"): antes de guardarlo
//     se pregunta al servidor si ya existe, así dos dispositivos no lo duplican.
//   - Antes de esa fecha no existe: se ve en Agenda → Tarjetas y cuenta como ≈
//     en el resumen al que va a entrar (cargosFuturos).
//   - Borrar un cargo lo anota como "este mes no": si no, se volvería a registrar.

export const conTarjeta = (fijo) => Boolean(fijo.medioPagoId)

export const idDeCargo = (fijoId, fecha) => `fijo-${fijoId}-${claveDia(fecha)}`

// El movimiento de un cargo (como lo guarda crearMovimiento, con fechas Date).
export function cargoDeFijo(fijo, fecha) {
  return {
    tipo: 'gasto',
    monto: montoVigente(fijo, fecha),
    moneda: fijo.moneda,
    fecha,
    estado: 'pagado',
    concepto: fijo.concepto ?? '',
    categoriaId: fijo.categoriaId,
    subcategoriaId: fijo.subcategoriaId ?? null,
    medioPagoId: fijo.medioPagoId,
    fechaVto: null,
    fijo: { id: fijo.id, fecha },
  }
}

// Los cargos que ya tendrían que estar registrados (de hoy para atrás, hasta
// MESES_ATRAS meses), sin los omitidos ni los `conocidos` (ids que ya se sabe
// que existen). Cada uno: { id, datos, medio }.
// Un cargo de ANTES de crear el fijo que cae en un resumen ya vencido se da por
// pagado (`yaPagada`), como una compra vieja: ese resumen ya se pagó.
export function cargosARegistrar(fijos, mediosPago, guardados, hoy = new Date(), conocidos = new Set()) {
  const manana = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 1)
  const desde = sumarMeses(inicioDeMes(hoy), -MESES_ATRAS)
  const cargos = []
  for (const fijo of fijos) {
    if (!conTarjeta(fijo)) continue
    // Una tarjeta archivada no recibe cargos: el usuario ya no la ve (ver planQuitarTarjeta).
    const medio = mediosPago.find((m) => m.id === fijo.medioPagoId && m.tipo === 'credito' && !m.archivado)
    if (!medio) continue
    const creado = soloDia(fijo.creadoEn ?? hoy)
    for (const fecha of ocurrenciasEntre(fijo, desde, manana)) {
      const id = idDeCargo(fijo.id, fecha)
      if (fijo.omitidos.includes(claveDia(fecha)) || conocidos.has(id)) continue
      const datos = cargoDeFijo(fijo, fecha)
      if (fecha < creado && resumenVencidoDeCompra(medio, guardados, fecha, hoy)) datos.yaPagada = true
      cargos.push({ id, datos, medio })
    }
  }
  return cargos
}

// Los cargos que vienen (de mañana hasta `hasta`), como compras "estimadas":
// así el resumen abierto (y el libre y la proyección) ya los cuentan, con ≈.
export function cargosFuturos(fijos, hoy, hasta) {
  const manana = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 1)
  const lista = []
  for (const fijo of fijos) {
    if (!conTarjeta(fijo)) continue
    for (const fecha of ocurrenciasEntre(fijo, manana, hasta)) {
      if (fijo.omitidos.includes(claveDia(fecha))) continue
      lista.push({ ...cargoDeFijo(fijo, fecha), id: idDeCargo(fijo.id, fecha), estimado: true, esFijo: true })
    }
  }
  return lista
}

// El próximo cargo de un fijo con tarjeta (para "Fijos en esta tarjeta"), sin los omitidos.
export function proximoCargo(fijo, hoy = new Date()) {
  const manana = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 1)
  const fechas = ocurrenciasEntre(fijo, manana, mismoDiaMeses(manana, 14))
  return fechas.find((f) => !fijo.omitidos.includes(claveDia(f))) ?? null
}

// Los fijos que se siguen cargando en una tarjeta, con su próximo cargo (del más cercano al más lejano).
export function fijosEnTarjeta(fijos, medioPagoId, hoy = new Date()) {
  return fijos
    .filter((f) => f.medioPagoId === medioPagoId)
    .map((fijo) => ({ fijo, proximo: proximoCargo(fijo, hoy) }))
    .filter((x) => x.proximo)
    .sort((a, b) => a.proximo - b.proximo)
}

// Al quitar una tarjeta que tiene fijos: qué se hace con cada uno, según lo que eligió el usuario.
//   'pasar': dejan de cargarse solos y pasan a "A pagar" (sin tarjeta: se elige con qué al pagar).
//   'terminar': no se repiten más. Si el próximo cargo era el primero, el fijo no llegó a usarse: se borra.
// `seBorra`: la tarjeta nunca se usó y se borra. Un fijo terminado tampoco puede
// quedar apuntando a una tarjeta que no existe (las reglas lo rechazan).
// Devuelve [{ fijo, borrar: true }] o [{ fijo, cambios: { medioPagoId?, hasta? } }].
export function planQuitarTarjeta(fijos, medioPagoId, destino, { seBorra = false, hoy = new Date() } = {}) {
  return fijosEnTarjeta(fijos, medioPagoId, hoy).map(({ fijo, proximo }) => {
    if (destino === 'pasar') return { fijo, cambios: { medioPagoId: null } }
    if (proximo <= fijo.desde) return { fijo, borrar: true }
    const hasta = new Date(proximo.getFullYear(), proximo.getMonth(), proximo.getDate() - 1)
    return { fijo, cambios: seBorra ? { hasta, medioPagoId: null } : { hasta } }
  })
}

// Al cargar con "+" una compra con tarjeta: ¿es un fijo que ya se registra solo
// en esa tarjeta? (mismo medio y categoría, y subcategoría si el fijo tiene).
// Devuelve { fijo, fecha } con el cargo de este mes, o null.
export function cargoParecido(fijos, { medioPagoId, categoriaId, subcategoriaId }, hoy = new Date()) {
  if (!medioPagoId || !categoriaId) return null
  for (const fijo of fijos) {
    if (fijo.medioPagoId !== medioPagoId || fijo.categoriaId !== categoriaId) continue
    if (fijo.subcategoriaId && fijo.subcategoriaId !== subcategoriaId) continue
    const [fecha] = ocurrenciasEntre(fijo, inicioDeMes(hoy), sumarMeses(inicioDeMes(hoy), 1))
    if (fecha) return { fijo, fecha }
  }
  return null
}
