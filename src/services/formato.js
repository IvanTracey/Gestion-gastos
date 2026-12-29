// Formato de montos y fechas al estilo argentino. Funciones puras: no leen ni
// guardan nada, así se prueban fácil (formato.test.js).

// ---------------------------------------------------------------------------
// Montos
// ---------------------------------------------------------------------------

const DECIMALES_MAX = 2

// Arregla lo que el usuario va tipeando en el campo del monto y lo devuelve con
// puntos de miles y coma decimal: "12500,5" → "12.500,5".
// `anterior` es el texto que había antes de la tecla: sirve para saber si
// recién tipeó un punto. Algunos teclados numéricos solo tienen "." y no ",";
// en ese caso lo tomamos como la coma decimal (los puntos de miles los pone la app).
export function formatearEntradaMonto(texto, anterior = '') {
  let t = texto
  if (t.endsWith('.') && t.length > anterior.length && !t.includes(',')) {
    t = t.slice(0, -1) + ','
  }
  t = t.replace(/\./g, '').replace(/[^\d,]/g, '')

  const coma = t.indexOf(',')
  let entero = coma === -1 ? t : t.slice(0, coma)
  const decimales =
    coma === -1
      ? null
      : t
          .slice(coma + 1)
          .replace(/,/g, '')
          .slice(0, DECIMALES_MAX)

  entero = entero.replace(/^0+(?=\d)/, '') // sin ceros a la izquierda ("007" → "7")
  if (entero === '' && decimales !== null) entero = '0' // ",5" → "0,5"

  const conMiles = entero.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return decimales === null ? conMiles : `${conMiles},${decimales}`
}

// "12.500,50" → 12500.5. Devuelve NaN si no hay un número.
export function parsearMonto(texto) {
  const limpio = String(texto).replace(/\./g, '').replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(limpio) && !/^\d+\.$/.test(limpio)) return NaN
  return Number(limpio)
}

// Cómo se muestra un monto (se guarda siempre el valor exacto):
// - Pesos: sin decimales, redondeado → "$ 12.501".
// - Dólares: con centavos solo si los hay → "US$ 30", "US$ 9,99".
export function formatearMoneda(monto, moneda = 'ARS') {
  const conCentavos = moneda === 'USD' && Math.round(monto * 100) % 100 !== 0
  const numero = monto.toLocaleString('es-AR', {
    minimumFractionDigits: conCentavos ? 2 : 0,
    maximumFractionDigits: conCentavos ? 2 : 0,
  })
  return `${moneda === 'USD' ? 'US$' : '$'} ${numero}`
}

// ---------------------------------------------------------------------------
// Fechas
// ---------------------------------------------------------------------------

// Fecha de un <input type="date"> ("2026-12-09") → Date.
// La creamos a las 12 del mediodía de la hora local: si fuera a las 00:00, un
// cambio de zona horaria podría correrla al día anterior.
export function fechaDesdeInput(texto) {
  const [anio, mes, dia] = texto.split('-').map(Number)
  return new Date(anio, mes - 1, dia, 12)
}

// Date → "2026-12-09", para precargar un <input type="date">.
export function fechaAInput(fecha) {
  const mes = String(fecha.getMonth() + 1).padStart(2, '0')
  const dia = String(fecha.getDate()).padStart(2, '0')
  return `${fecha.getFullYear()}-${mes}-${dia}`
}

export function ayer(desde = new Date()) {
  const f = new Date(desde)
  f.setDate(f.getDate() - 1)
  return f
}

// Primer día del mes de `fecha`, a las 00:00 (sirve como "desde" de una consulta).
export function inicioDeMes(fecha) {
  return new Date(fecha.getFullYear(), fecha.getMonth(), 1)
}

// ¿Las dos fechas caen el mismo día (del calendario local)?
export function mismoDia(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

// Mismo día 1, `n` meses después (o antes, con n negativo).
export function sumarMeses(fecha, n) {
  return new Date(fecha.getFullYear(), fecha.getMonth() + n, 1)
}

// "diciembre de 2026" → "Diciembre 2026"
export function nombreMes(fecha) {
  const mes = fecha.toLocaleDateString('es-AR', { month: 'long' })
  return `${mes[0].toUpperCase()}${mes.slice(1)} ${fecha.getFullYear()}`
}

// "Hoy", "Ayer" o "Miércoles 3 de diciembre".
export function etiquetaDia(fecha, hoy = new Date()) {
  const clave = fechaAInput(fecha)
  if (clave === fechaAInput(hoy)) return 'Hoy'
  if (clave === fechaAInput(ayer(hoy))) return 'Ayer'
  const texto = fecha.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' })
  return `${texto[0].toUpperCase()}${texto.slice(1)}`.replace(',', '')
}

// 20/12
export function fechaCorta(fecha) {
  return fecha.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' })
}

// ¿La fecha es posterior a hoy? (sirve para no aceptar pagos "en el futuro")
export function esFutura(fecha, hoy = new Date()) {
  const finDeHoy = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate(), 23, 59, 59, 999)
  return fecha > finDeHoy
}

// Pasa la elección de fecha del formulario (Hoy | Ayer | Otra + "2026-12-09")
// a un Date. Tira un error si falta o si es futura (lo pagado ya pasó).
export function resolverFecha(cuando, fechaOtra, hoy = new Date()) {
  if (cuando === 'hoy') return new Date(hoy)
  if (cuando === 'ayer') return ayer(hoy)
  if (!fechaOtra) throw new Error('Elegí la fecha.')
  const fecha = fechaDesdeInput(fechaOtra)
  if (esFutura(fecha, hoy)) throw new Error('La fecha no puede ser futura. Si es más adelante, agendalo.')
  return fecha
}

// Igual, pero null si todavía no hay una fecha válida (mientras se completa el formulario).
export function fechaSiEsValida(cuando, fechaOtra, hoy = new Date()) {
  try {
    return resolverFecha(cuando, fechaOtra, hoy)
  } catch {
    return null
  }
}

// 1500.5 → "1.500,5": un monto guardado, en el formato del campo del monto.
export function montoATexto(monto) {
  return formatearEntradaMonto(String(monto).replace('.', ','))
}

// Para editar: qué opción de fecha (Hoy | Ayer | Otra) corresponde a una fecha guardada.
export function opcionDeFecha(fecha, hoy = new Date()) {
  const texto = fechaAInput(fecha)
  if (texto === fechaAInput(hoy)) return { cuando: 'hoy', fechaOtra: texto }
  if (texto === fechaAInput(ayer(hoy))) return { cuando: 'ayer', fechaOtra: texto }
  return { cuando: 'otra', fechaOtra: texto }
}
