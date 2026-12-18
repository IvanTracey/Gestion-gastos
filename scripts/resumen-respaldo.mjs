// Resumen de un respaldo, para comprobar que está completo comparándolo con
// lo que muestra la app. Lo usa `npm run respaldo` al terminar y también
// `npm run respaldo:ver -- respaldos/archivo.json` para revisar uno viejo.

import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const fecha = (v) => (v?._fecha ? new Date(v._fecha) : null)
const dinero = (monto, moneda) =>
  `${moneda === 'USD' ? 'US$' : '$'} ${monto.toLocaleString('es-AR', { maximumFractionDigits: moneda === 'USD' ? 2 : 0 })}`
const dia = (f) => f.toLocaleDateString('es-AR')
// "1 gasto" / "3 gastos"
const cuantos = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`

export function resumirRespaldo(r, hoy = new Date()) {
  const movs = r.movimientos.map((m) => ({ ...m, fecha: fecha(m.fecha) }))
  const lineas = []
  lineas.push(
    `Cuenta: ${r.usuario.email} · respaldo del ${new Date(r.creado).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23' })}`,
  )

  // Movimientos: cuántos, desde cuándo y de qué tipo.
  const tipos = {
    gasto: ['gasto', 'gastos'],
    ingreso: ['ingreso', 'ingresos'],
    ajuste: ['ajuste', 'ajustes'],
    pagoResumen: ['pago de resumen', 'pagos de resumen'],
  }
  const porTipo = Object.entries(tipos)
    .map(([t, nombres]) => [movs.filter((m) => m.tipo === t).length, nombres])
    .filter(([n]) => n > 0)
    .map(([n, [uno, varios]]) => cuantos(n, uno, varios))
  const pendientes = movs.filter((m) => m.estado === 'pendiente').length
  const fechas = movs
    .map((m) => m.fecha)
    .filter(Boolean)
    .sort((a, b) => a - b)
  lineas.push(
    `Movimientos: ${movs.length}${porTipo.length ? ` (${porTipo.join(', ')})` : ''}` +
      (pendientes ? ` · ${cuantos(pendientes, 'agendado', 'agendados')}` : ''),
  )
  if (fechas.length) lineas.push(`  Del ${dia(fechas[0])} al ${dia(fechas.at(-1))}`)

  // Las cuentas que tienen que coincidir con la app.
  lineas.push('', 'Para comparar con la app:')
  for (const moneda of ['ARS', 'USD']) {
    const deMoneda = movs.filter((m) => m.moneda === moneda)
    if (!deMoneda.length && moneda === 'USD') continue
    const saldo = deMoneda.reduce((s, m) => s + (m.impactoSaldo ?? 0), 0)
    // Igual que el inicio: compras pagadas menos los descuentos de la tarjeta.
    const gastadoMes = deMoneda
      .filter(
        (m) =>
          (m.tipo === 'gasto' || m.tipo === 'descuento') &&
          m.estado === 'pagado' &&
          m.fecha?.getFullYear() === hoy.getFullYear() &&
          m.fecha?.getMonth() === hoy.getMonth(),
      )
      .reduce((s, m) => s + (m.tipo === 'descuento' ? -m.monto : m.monto), 0)
    lineas.push(`  ${moneda}: Disponible ${dinero(saldo, moneda)} · Gastado este mes ${dinero(gastadoMes, moneda)}`)
  }
  lineas.push('  (Inicio de la app, en la misma moneda: tienen que dar igual.)')

  const activas = r.categorias.filter((c) => !c.archivada).length
  const mediosActivos = r.mediosPago.filter((m) => !m.archivado).length
  lineas.push(
    '',
    `Categorías: ${cuantos(activas, 'activa', 'activas')}` +
      (r.categorias.length - activas ? `, ${cuantos(r.categorias.length - activas, 'archivada', 'archivadas')}` : ''),
    `Medios de pago: ${cuantos(mediosActivos, 'activo', 'activos')}` +
      (r.mediosPago.length - mediosActivos
        ? `, ${cuantos(r.mediosPago.length - mediosActivos, 'archivado', 'archivados')}`
        : ''),
  )
  // Los respaldos anteriores al PR #15 no traen los períodos de las tarjetas.
  if (r.periodos) lineas.push(`Resúmenes de tarjeta con fechas cargadas: ${r.periodos.length}`)
  if (r.fijos) lineas.push(`Gastos e ingresos fijos: ${r.fijos.length}`)
  return lineas
}

// npm run respaldo:ver -- respaldos/archivo.json
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const archivo = process.argv[2]
  if (!archivo) {
    console.error('Indicá el archivo: npm run respaldo:ver -- respaldos/respaldo-....json')
    process.exit(1)
  }
  const respaldo = JSON.parse(await readFile(archivo, 'utf8'))
  console.log(resumirRespaldo(respaldo).join('\n'))
}
